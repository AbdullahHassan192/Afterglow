import { after } from "next/server";
import { parseBrowserEvent, hasAnalyticsChoice } from "../../analytics/events";
import { analyticsSettings, createEvent, sendAnalytics } from "../../analytics/server";
import { guestDatabase } from "../../guest/server";

async function readEvent(request: Request) {
  if (!request.body || request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let content = "";
  let bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 4096) { await reader.cancel(); return null; }
      content += decoder.decode(chunk.value, { stream: true });
    }
    return parseBrowserEvent(JSON.parse(content + decoder.decode()));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  const settings = analyticsSettings();
  if (!settings || !hasAnalyticsChoice(request.headers.get("cookie") ?? "")) return new Response(null, { status: 204 });
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== new URL(request.url).origin && !["https://" + host, "http://" + host].includes(origin))) return new Response(null, { status: 403 });

  const input = await readEvent(request);
  if (!input) return new Response(null, { status: 400 });
  const event = createEvent(input.event, input.browserId, { ...input.properties, capture_source: "browser" });
  const token = input.event === "host_auth_completed" && request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  after(async () => {
    try {
      if (token && input.properties.actor_role === "host") {
        try {
          const { data } = await guestDatabase().auth.getUser(token);
          if (data.user && data.user.id !== input.browserId) {
            await sendAnalytics(settings, createEvent("$identify", data.user.id, { $anon_distinct_id: input.browserId, capture_source: "server" }));
          }
        } catch { /* The browser event remains useful if identity verification is unavailable. */ }
      }
      await sendAnalytics(settings, event);
    } catch { /* Product actions continue if analytics is unavailable. */ }
  });
  return new Response(null, { status: 202 });
}
