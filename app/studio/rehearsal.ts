import type { GuestRoom, Inbox } from "../guest/shared";
import type { Wedding } from "./wedding";

export const rehearsalKey = "guestpaper:open-rehearsal";
export type RehearsalLink = { weddingId: string; editor: string; expiresAt: string };
export type RehearsalDeskData = {
  wedding: Wedding;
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
  >;
};
