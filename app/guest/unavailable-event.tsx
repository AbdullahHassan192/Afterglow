"use client";

import { useAnalyticsView } from "../analytics/browser";

export function GuestUnavailableEvent({ unavailable }: { unavailable: boolean }) {
  useAnalyticsView("guest_join_viewed", { actor_role: "guest", surface: "guest_compose", mode: "unknown",
    join_state: unavailable ? "unavailable" : "invalid" }, "join-unavailable");
  return null;
}
