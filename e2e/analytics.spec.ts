import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

type Capture = { event: string; uuid: string; distinct_id: string; properties: Record<string, unknown> };
type Payload = Record<string, string>;

const room = {
  id: crypto.randomUUID(), sample: "brooklyn", join_token: crypto.randomUUID(), editor_token: crypto.randomUUID(),
  reader_token: crypto.randomUUID(), wedding_id: null, expires_at: new Date(Date.now() + 86400000).toISOString(),
  capacity: 5, open: true, screen_layout: "broadsheet", rotation_paused: false,
};
const received: Capture[] = [];
let story: Record<string, string | number> | undefined;
let pending: (Capture & { attempts: number; timestamp: string }) | undefined;
let claims = 0;
let fixture: ReturnType<typeof createServer>;

const json = (response: ServerResponse, body: unknown, status = 200) => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};

async function body(request: IncomingMessage) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url!, "http://127.0.0.1");
  const path = url.pathname;
  if (path === "/i/v1/analytics/events") {
    const { batch } = JSON.parse(await body(request)) as { batch: Capture[] };
    if (request.headers.authorization !== "Bearer phc_test_guestpaper" || request.headers["posthog-request-id"] !== batch[0].uuid) return json(response, {}, 400);
    received.push(...batch);
    return json(response, { results: Object.fromEntries(batch.map(event => [event.uuid, { result: "ok" }])) });
  }
  if (path === "/rest/v1/rpc/start_guest_demo") return json(response, room);
  if (path === "/rest/v1/guest_rooms") return json(response, [room]);
  if (path === "/rest/v1/guest_stories") {
    response.setHeader("Content-Range", story ? "0-0/1" : "*/0");
    if (request.method === "HEAD") return response.end();
    const matches = story && (url.searchParams.get("status") !== "eq.approved" || story.status === "approved");
    return json(response, matches ? [story] : []);
  }
  if (path === "/rest/v1/rpc/record_guest_story_measured") {
    const payload: Payload = JSON.parse(await body(request));
    if (story) return json(response, "duplicate");
    const id = crypto.randomUUID();
    const timestamp = new Date().toISOString();
    story = { id, request_id: payload.p_request, headline: payload.p_headline, caption: payload.p_caption,
      byline: payload.p_byline, photo_path: payload.p_photo, crop: 50, revision: 1, created_at: timestamp, status: "pending" };
    pending = {
      event: "guest_story_submitted", uuid: crypto.randomUUID(), distinct_id: payload.p_browser, timestamp,
      attempts: 1, properties: { mode: "qr_demo", room_id: room.id, story_key: id, capture_source: "db",
        guest_visit_id: payload.p_visit, attempt_id: payload.p_attempt },
    };
    return json(response, "saved");
  }
  if (path === "/rest/v1/guestpaper_analytics_outbox" && request.method === "DELETE") {
    pending = undefined;
    return response.writeHead(204).end();
  }
  if (path === "/rest/v1/rpc/claim_guestpaper_analytics") {
    claims++;
    return json(response, pending && claims === 1 ? [pending] : []);
  }
  if (path === "/rest/v1/rpc/moderate_guest_story" && story) {
    story.status = "approved";
    story.revision = 2;
    return json(response, true);
  }
  if (path === "/rest/v1/rpc/read_guest_edition") {
    return json(response, { ...room, availability: "open", wedding: null, stories: story?.status === "approved" ? [story] : [] });
  }
  if (path === "/rest/v1/rpc/edition_photo") return json(response, story?.photo_path ?? null);
  if (path === "/storage/v1/object/sign/guest-photos") {
    const { paths } = JSON.parse(await body(request)) as { paths: string[] };
    return json(response, paths.map(path => ({ path, signedURL: "/object/sign/guest-photos/" + path })));
  }
  if (path.startsWith("/storage/v1/object/")) {
    if (request.method === "POST") { await body(request); return json(response, { Key: path }); }
    if (request.method === "GET") {
      response.writeHead(200, { "Content-Type": "image/webp" });
      return response.end(await readFile("public/weddings/brooklyn.webp"));
    }
  }
  return json(response, null, 404);
}

async function optIn(page: Page) {
  await page.getByText("Usage analytics", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Share usage events with PostHog" }).check();
  await expect.poll(() => page.evaluate(() => document.cookie)).toContain("guestpaper_usage=on");
}

test.describe("manual PostHog delivery", () => {
  test.skip(process.env.TEST_ANALYTICS !== "1", "Use TEST_ANALYTICS=1 for the local analytics receiver");

  test.beforeAll(async () => {
    fixture = createServer((req, res) => void handle(req, res).catch(() => json(res, null, 500)));
    await new Promise<void>((resolve, reject) => fixture.once("error", reject).listen(3102, "127.0.0.1", resolve));
  });

  test.afterAll(async () => {
    if (!fixture) return;
    fixture.closeAllConnections();
    await new Promise<void>(resolve => fixture.close(() => resolve()));
  });

  test.beforeEach(() => { received.length = 0; story = undefined; pending = undefined; claims = 0; });

  // The /demo page and its two-device demo were removed. Port this to the rehearsal studio (first-run plan, section B).
  test.fixme("opts in before capturing the solo funnel and rejects private event fields", async ({ page }) => {
    const browserRequests: string[] = [];
    page.on("request", request => { if (request.url().endsWith("/api/analytics")) browserRequests.push(request.url()); });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("link",{name:"Demo",exact:true}).click();
    const demo = page.getByRole("button", { name: "Try the live demo", exact: true });
    await demo.click();
    await expect(page.getByRole("button", { name: "Send for review" })).toBeEnabled();
    expect(browserRequests).toHaveLength(0);
    await page.keyboard.press("Escape");
    await optIn(page);
    await demo.click();
    await page.getByRole("textbox", { name: /Caption/ }).fill("Private note from the dance floor");
    await page.getByRole("button", { name: "Send for review" }).click();
    await page.getByRole("button", { name: "Show on screen" }).click();
    await expect.poll(() => received.map(event => event.event)).toEqual(expect.arrayContaining([
      "home_viewed", "home_cta_clicked", "solo_demo_started", "demo_story_sent", "demo_story_published",
    ]));
    const soloEvents = received.filter(event => event.properties.mode === "solo_demo");
    expect(new Set(soloEvents.map(event => event.properties.attempt_id)).size).toBe(1);
    expect(soloEvents.every(event => event.properties.onboarding_version === "live_wall_v1")).toBe(true);
    const result = await page.evaluate(async () => fetch("/api/analytics", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        event: "home_viewed", browser_id: crypto.randomUUID(), properties: { headline: "Private note", actor_role: "visitor",
          mode: "marketing", surface: "home", visit_id: crypto.randomUUID(), $current_url: location.href },
      }),
    }).then(response => response.status));
    expect(result).toBe(400);
    expect(JSON.stringify(received)).not.toMatch(/Private note|Grandma steals|localhost|https?:\/\//);
    await page.keyboard.press("Escape");
    await page.getByRole("checkbox", { name: "Share usage events with PostHog" }).uncheck();
    const before = browserRequests.length;
    await demo.click();
    await expect(page.getByRole("button", { name: "Send for review" })).toBeEnabled();
    expect(browserRequests).toHaveLength(before);
  });

  // The /demo page and its two-device demo were removed. Port this to the rehearsal studio (first-run plan, section B).
  test.fixme("a retried guest submission and an independent display join the same room", async ({ browser, page }) => {
    test.setTimeout(90000);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("link",{name:"Demo",exact:true}).click();
    await optIn(page);
    await page.getByRole("button", { name: "Try on two devices", exact: true }).click();
    await page.getByRole("button", { name: "Create sample QR code" }).click();
    const baseURL = new URL(page.url()).origin;
    const guestContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const screenContext = await browser.newContext({ baseURL });
    try {
      const guest = await guestContext.newPage();
      const screen = await screenContext.newPage();
      await guest.goto("/join/" + room.join_token + "?via=projector_qr", { waitUntil: "networkidle" });
      await optIn(guest);
      await screen.goto("/screen/" + room.reader_token, { waitUntil: "networkidle" });
      await optIn(screen);
      await expect.poll(() => received.some(event => event.event === "screen_ready")).toBe(true);
      let drop = true;
      await guest.route("**/api/join/" + room.join_token, async route => {
        if (drop && route.request().method() === "POST") {
          drop = false;
          expect((await route.fetch()).ok()).toBe(true);
          return route.abort();
        }
        return route.continue();
      });
      await guest.locator('input[type="file"]').last().setInputFiles("public/weddings/brooklyn.webp");

      await guest.getByLabel("Headline").fill("Private headline marker");
      await guest.getByLabel(/Caption/).fill("Private caption marker");
      await guest.getByRole("button", { name: "Send photo" }).click();
      await guest.getByRole("button", { name: "Retry delivery" }).click();
      await expect(guest.getByRole("heading", { name: "Photo sent" })).toBeVisible();
      await page.getByRole("button", { name: /Private headline marker/ }).first().click();
      await page.getByRole("button", { name: "Show on screen" }).click();
      await expect.poll(() => received.map(event => event.event), { timeout: 15000 }).toEqual(expect.arrayContaining([
        "guest_join_viewed", "guest_story_submitted", "guest_receipt_viewed", "story_moderation_applied", "screen_first_story_rendered",
      ]));
      const [submitted] = received.filter(event => event.event === "guest_story_submitted");
      expect(received.filter(event => event.event === "guest_story_submitted")).toHaveLength(1);
      const displayed = received.find(event => event.event === "screen_first_story_rendered")!;
      expect(displayed.properties).toMatchObject({ room_id: room.id, story_key: submitted.properties.story_key, first_story_present_on_load: false });
      expect(displayed.distinct_id).not.toBe(submitted.distinct_id);
      expect(received.find(event => event.event === "guest_join_viewed")?.properties.entry_source).toBe("projector_qr");
      expect(received.find(event => event.event === "guest_submit_clicked")?.distinct_id).toBe(submitted.distinct_id);
      await page.getByRole("button", { name: "Preview PDF" }).click();
      const preview = page.getByRole("dialog", { name: "Print preview" });
      await expect(preview.locator("canvas:not(.sr-only)")).toBeVisible({ timeout: 25000 });
      const download = page.waitForEvent("download");
      await preview.getByRole("link", { name: "Download the edition" }).click();
      const pdf = await readFile((await (await download).path())!);
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      await expect.poll(() => received.map(event => event.event)).toEqual(expect.arrayContaining(["pdf_generation_requested", "pdf_preview_ready", "pdf_download_started"]));
      const exports = received.filter(event => event.event.startsWith("pdf_") && event.properties.edition_type === "proof");
      expect(new Set(exports.map(event => event.properties.export_id)).size).toBe(1);
      const wire = JSON.stringify(received);
      for (const secret of [room.join_token, room.reader_token, room.editor_token, "Private headline marker", "Private caption marker", "brooklyn.webp"]) expect(wire).not.toContain(secret);
    } finally { await guestContext.close(); await screenContext.close(); }
  });
});
