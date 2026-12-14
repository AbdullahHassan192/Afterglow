import type { GuestRoom, Inbox } from "../guest/shared";
import type { Wedding } from "./wedding";

export const rehearsalKey = "guestpaper:open-rehearsal";
export type RehearsalLink = { weddingId: string; editor: string; expiresAt: string };
export type RehearsalDeskData = {
  wedding: Wedding;
  // The newspaper layout saved on the server, or null until the couple edits the newspaper.
  layout: object | null;
  inbox: Inbox;
  room: Pick<
    GuestRoom,
    | "id"
    | "join_token"
    | "reader_token"
    | "expires_at"
    | "open"
    | "guest_style" | "projector_style" | "screen_interval"
    | "screen_scene"
    | "questions"
    | "tallies"
    | "sample_tallies"
    | "show_samples"
    | "capacity"
  >;
};

// A rehearsal can start without a date. Until the couple sets one, use a date about three months away.
export function defaultWeddingDate(now = new Date()) {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 3, now.getUTCDate()));
  return date.toISOString().slice(0, 10);
}
