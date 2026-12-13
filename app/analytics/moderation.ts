"use client";

import type { Moderation } from "../guest/shared";
import type { AnalyticsContext } from "./events";
import { track } from "./browser";

export function trackModeration(context: AnalyticsContext, edit: Moderation, story?: { status: ModerationStatus; created_at: string }) {
  const action = edit.action;
  if (!story || (action !== "approve" && action !== "decline" && action !== "remove" && action !== "restore")) return;
  const next = { approve: "approved", decline: "declined", remove: "removed", restore: "pending" } as const;
  if (story.status === next[action]) return;
  const elapsed = Date.now() - Date.parse(story.created_at);
  track("story_moderation_applied", { ...context, story_key: edit.id, story_revision: edit.revision + 1,
    action, previous_status: story.status, new_status: next[action],
    time_since_submission_ms: elapsed >= 0 && elapsed <= 86_400_000 ? elapsed : undefined,
  }, { once: `${edit.id}:${edit.revision}:${action}` });
}

type ModerationStatus = "pending" | "approved" | "declined" | "removed";
