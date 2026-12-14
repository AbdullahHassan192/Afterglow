import { afterEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("../app/guest/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../app/guest/server")>()),
  guestDatabase: vi.fn(),
}));
import { guestDatabase } from "../app/guest/server";
import { POST } from "../app/api/draft/route";

const room = crypto.randomUUID();
const request = () =>
  new Request("http://localhost/api/draft", {
    method: "POST",
    headers: { Authorization: "Bearer host" },
    body: JSON.stringify({ room }),
  });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
test("drafts explain when AI is unavailable", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("GROQ_API_KEY", "");
  expect((await POST(request())).status).toBe(503);
});
test("drafts require ownership and send only approved text to the model", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test");
  vi.stubEnv("GROQ_API_KEY", "");
  const response = {
    output: [
      { content: [{ text: JSON.stringify({ stories: [{ headline: "One last dance", caption: "Jo waved." }] }) }] },
    ],
  };
  const fetchMock = vi.fn().mockResolvedValue(Response.json(response));
  vi.stubGlobal("fetch", fetchMock);
  const owner = vi
    .fn()
    .mockResolvedValueOnce({ data: null })
    .mockResolvedValue({ data: { id: room } });
  const select = vi.fn().mockReturnThis();
  const eq = vi.fn().mockReturnThis();
  const api = {
    auth: { getUser: async () => ({ data: { user: { id: "host" } } }) },
    from: vi.fn().mockReturnThis(),
    select,
    eq,
    maybeSingle: owner,
    single: async () => ({ data: { capacity: 200, show_samples: true }, error: null }),
    order: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    limit: async () => ({ data: [{ id: "story", headline: "Goodbye", caption: "Jo waved." }] }),
    update: vi.fn().mockReturnThis(),
    or: () => ({ select: async () => ({ data: [{}] }) }),
  };
  vi.mocked(guestDatabase).mockReturnValue(api as unknown as ReturnType<typeof guestDatabase>);
  expect((await POST(request())).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
  const res = await POST(request());
  expect(await res.json()).toEqual({
    stories: [{ id: "story", headline: "One last dance", caption: "Jo waved.", byline: "" }],
  });
  expect(eq).toHaveBeenCalledWith("status", "approved");
  expect(eq).toHaveBeenCalledWith("weddings.owner_id", "host");
  // A live wedding's drafts never use sample content, even while it is showing.
  expect(eq).toHaveBeenCalledWith("sample", false);
  expect(JSON.parse(JSON.parse(fetchMock.mock.calls[0][1].body).input)).toEqual([
    { headline: "Goodbye", caption: "Jo waved." },
  ]);
});
