import { expect, test, vi } from "vitest";
import { parseBrowserEvent } from "../app/analytics/events";
import { createEvent, sendAnalytics, type AnalyticsSettings } from "../app/analytics/server";

vi.mock("server-only", () => ({}));

const browserId = crypto.randomUUID();
const properties = { actor_role: "guest", surface: "guest_compose", mode: "rehearsal", visit_id: crypto.randomUUID(), join_state: "open" };

test("manual browser events reject free text, URL properties and server-only outcomes", () => {
  const event = { event: "guest_join_viewed", browser_id: browserId, properties };
  expect(parseBrowserEvent(event)).toEqual({ event: event.event, browserId, properties });
  expect(parseBrowserEvent({ ...event, event: "guest_story_submitted" })).toBeNull();
  for (const extra of [{ headline: "private" }, { $current_url: "https://localhost/join/token" }, { join_state: "private" }, { room_id: "https://localhost/join/token" }]) {
    expect(parseBrowserEvent({ ...event, properties: { ...properties, ...extra } })).toBeNull();
  }
});

test("PostHog v1 retries preserve the event UUID and committed timestamp", async () => {
  const settings: AnalyticsSettings = { token: "phc_test", host: "https://us.i.posthog.com", environment: "preview", traffic: "automated", release: undefined };
  const event = createEvent("guest_join_viewed", browserId, properties);
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ results: { [event.uuid]: { result: "retry" } } }))
    .mockResolvedValueOnce(Response.json({ results: { [event.uuid]: { result: "ok" } } }));
  vi.stubGlobal("fetch", fetch);
  try {
    expect(await sendAnalytics(settings, event)).toBe("retry");
    expect(await sendAnalytics(settings, event, 2)).toBe("accepted");
    const requests = fetch.mock.calls.map(([, init]) => ({ headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) }));
    expect(requests[0].body.batch).toEqual(requests[1].body.batch);
    expect(requests[1].headers.get("PostHog-Request-Id")).toBe(event.uuid);
    expect(requests[1].headers.get("PostHog-Attempt")).toBe("2");
    expect(requests[0].body.batch[0]).toMatchObject({ timestamp: event.timestamp,
      options: { process_person_profile: false }, properties: { environment: "preview", $geoip_disable: true },
    });
  } finally { vi.unstubAllGlobals(); }
});
