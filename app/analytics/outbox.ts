import "server-only";

import { after } from "next/server";
import type { guestDatabase } from "../guest/server";
import { analyticsSettings, sendAnalytics, type AnalyticsEvent, type AnalyticsSettings } from "./server";

type Database = ReturnType<typeof guestDatabase>;
type OutboxEvent = AnalyticsEvent & { attempts: number };

export async function drainAnalytics(db: Database, settings: AnalyticsSettings) {
  const { data, error } = await db.rpc("claim_guestpaper_analytics", { p_environment: settings.environment });
  if (error) throw error;
  const events = (data ?? []) as OutboxEvent[];
  const results = await Promise.allSettled(events.map(async event => {
    const { attempts, ...payload } = event;
    const result = await sendAnalytics(settings, payload, attempts);
    if (result === "accepted") {
      const { error } = await db.from("guestpaper_analytics_outbox").delete().eq("uuid", event.uuid).eq("attempts", attempts);
      if (error) throw error;
    } else if (result === "rejected") {
      const { error } = await db.from("guestpaper_analytics_outbox").update({ rejected: true }).eq("uuid", event.uuid).eq("attempts", attempts);
      if (error) throw error;
    }
    return result;
  }));
  return {
    claimed: events.length,
    sent: results.filter(result => result.status === "fulfilled" && result.value === "accepted").length,
    rejected: results.filter(result => result.status === "fulfilled" && result.value === "rejected").length,
  };
}

export function scheduleAnalyticsDrain(db: Database) {
  const settings = analyticsSettings();
  if (!settings) return;
  after(async () => {
    try { await drainAnalytics(db, settings); }
    catch { console.error("Guestpaper analytics outbox could not be drained."); }
  });
}
