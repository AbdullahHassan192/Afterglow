import "server-only";

import { isUUID } from "../guest/shared";
import { analyticsConfigured, hasAnalyticsChoice } from "./events";

type Environment = "development" | "preview" | "production";
type Properties = Record<string, string | number | boolean>;

export function analyticsSettings() {
  const token = process.env.POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.POSTHOG_HOST?.trim();
  const configured = process.env.GUESTPAPER_ANALYTICS_ENVIRONMENT ?? process.env.VERCEL_ENV;
  const environment: Environment = configured === "preview" || configured === "production" ? configured : "development";
  if (!analyticsConfigured || !token || !/^phc_[\w-]+$/.test(token) || !host) return null;
  if (!["https://us.i.posthog.com", "https://eu.i.posthog.com"].includes(host) &&
      !(process.env.NODE_ENV === "development" && /^http:\/\/127\.0\.0\.1:\d+$/.test(host))) return null;
  const configuredTraffic = process.env.GUESTPAPER_ANALYTICS_TRAFFIC;
  const traffic = configuredTraffic === "internal" || configuredTraffic === "automated" ? configuredTraffic : "public";
  const release = process.env.VERCEL_GIT_COMMIT_SHA;
  return { token, host, environment, traffic, release: release && /^[a-f0-9]{7,40}$/i.test(release) ? release : undefined };
}

export type AnalyticsSettings = NonNullable<ReturnType<typeof analyticsSettings>>;

export function requestAnalytics(request: Request) {
  if (!hasAnalyticsChoice(request.headers.get("cookie") ?? "") || request.headers.get("sec-fetch-site") === "cross-site") return null;
  const settings = analyticsSettings();
  const browserId = request.headers.get("X-Guestpaper-Analytics-Id");
  const visitId = request.headers.get("X-Guestpaper-Analytics-Visit");
  const attemptId = request.headers.get("X-Guestpaper-Analytics-Attempt");
  if (!settings || !isUUID(browserId) || !isUUID(visitId)) return null;
  return { settings, browserId: browserId.toLowerCase(), visitId: visitId.toLowerCase(), attemptId: isUUID(attemptId) ? attemptId.toLowerCase() : null };
}

export type AnalyticsEvent = {
  event: string;
  uuid: string;
  distinct_id: string;
  timestamp: string;
  properties: Properties;
};

export function createEvent(event: string, browserId: string, properties: Properties): AnalyticsEvent {
  return { event, uuid: crypto.randomUUID(), distinct_id: browserId, timestamp: new Date().toISOString(), properties };
}

export async function sendAnalytics(settings: AnalyticsSettings, event: AnalyticsEvent, attempt = 1) {
  const now = new Date().toISOString();
  const response = await fetch(settings.host + "/i/v1/analytics/events", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4000),
    headers: {
      Authorization: "Bearer " + settings.token,
      "Content-Type": "application/json",
      "User-Agent": "Guestpaper/1",
      "PostHog-Sdk-Info": "guestpaper/1.0.0",
      "PostHog-Request-Id": event.uuid,
      "PostHog-Attempt": String(attempt),
      "PostHog-Request-Timestamp": now,
    },
    body: JSON.stringify({ created_at: now, batch: [{
      ...event, timestamp: new Date(event.timestamp).toISOString(),
      options: { process_person_profile: event.event === "$identify", disable_skew_correction: true },
      properties: { ...event.properties, schema_version: 1, environment: settings.environment, traffic_type: settings.traffic,
        ...(settings.release ? { release: settings.release } : {}), $geoip_disable: true },
    }] }),
  });
  if (!response.ok) {
    if ([400, 413, 415].includes(response.status)) return "rejected";
    return "retry";
  }
  const result = (await response.json())?.results?.[event.uuid]?.result;
  if (result === "ok" || result === "warning") return "accepted";
  if (result === "drop") return "rejected";
  return "retry";
}
