import type { GuestAppearance,ProjectorAppearance } from "./presentation";
import { editions } from "../editions";

export const sampleNames = ["brooklyn", "tuscany", "lahore"] as const;
export type SampleName = (typeof sampleNames)[number];
export const rehearsalLimit = 5;
// A room above the rehearsal limit is a live wedding. Compare with this, never with the live limit itself.
export const isLiveCapacity = (capacity?: number | null) => (capacity ?? rehearsalLimit) > rehearsalLimit;
export const guestPhotoBucket = "guest-photos";
export const photoBytes = 3 * 1024 * 1024;

export function sampleEdition(sample: SampleName) {
  return editions[sampleNames.indexOf(sample)];
}

export function samplePublication(city: string) {
  return "The " + city + " Wedding Times";
}

export function isSampleName(value: unknown): value is SampleName {
  return typeof value === "string" && sampleNames.some(sample => sample === value);
}

export function isUUID(value: unknown): value is string {
  return typeof value === "string" && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
}

// randomUUID is unavailable on HTTP when testing with a phone on the local network.
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export type Question = { id:string; prompt:string; answer:"first"|"second" };
export type GuestRoom = {
  guest_style?:Partial<GuestAppearance>;
  projector_style?:Partial<ProjectorAppearance>;
  questions?:Question[];
  tallies?:Record<string,[number,number]>;
  sample_tallies?:Record<string,[number,number]>;
  show_samples?:boolean;
  screen_count?:number;
  auto_approve?:boolean;
  id: string;
  join_token: string;
  screen_interval?:number;
  screen_scene?:"stories"|"join"|"intermission";
  screen_step?:number;
  guest_language?: "en"|"es"|"it"|"ur";
  guest_slug?:string|null;
  slug_join_token?:string|null;
  capacity?: number;
  note_capacity?: number;
  helper_token?: string | null;
  editor_token: string | null;
  expires_at: string | null;
  wedding_id: string | null;
  sample: SampleName | null;
  open: boolean;
  reader_token: string;
  screen_layout: ScreenLayout;
  rotation_paused: boolean;
};

export type GuestStory = {
  id: string;
  headline: string;
  caption: string;
  byline: string;
  created_at: string;
  published_at?:string;
  status: "pending" | "approved" | "declined" | "removed";
  photo_path: string | null;
  featured?: boolean;
  crop?: number;
  revision: number;
  sample?: boolean;
};

export const guestStoryColumns = "id,headline,caption,byline,created_at,status,photo_path,revision,featured,crop,published_at,sample";

// Sample content points at static files shared by every rehearsal, not at storage.
export const samplePhotoUrl = (path: string) => (path.startsWith("sample/") ? "/weddings/" + path : null);

// A live wedding stops showing sample content on its wedding day. Dates are plain YYYY-MM-DD strings.
export function samplesVisible(room: Pick<GuestRoom, "show_samples" | "capacity">, weddingDate?: string) {
  if (room.show_samples === false) return false;
  return !isLiveCapacity(room.capacity) || !weddingDate || weddingDate > new Date().toISOString().slice(0, 10);
}

// Keep sample rows only while sample content is visible.
export function visibleStories<T extends Pick<GuestStory, "sample" | "photo_path">>(stories: T[], visible: boolean) {
  return stories.filter(story => visible || !story.sample);
}

export const screenLayouts = { single: "Single story", broadsheet: "Multi-story broadsheet", cinema:"Cinema", album:"Wedding album",gallery:"Photo gallery" } as const;
export type ScreenLayout = keyof typeof screenLayouts;
export const rotatesOne=(layout:ScreenLayout)=>layout==="single"||layout==="cinema"||layout==="album";
export type ScreenSettings = Pick<GuestRoom, "screen_count" | "auto_approve" | "screen_layout" | "rotation_paused" | "screen_interval" | "screen_scene" | "screen_step" | "projector_style">;

export type StoryText = Pick<GuestStory, "headline" | "caption" | "byline">;
export const storyTextLimits = { headline: 72, caption: 155, byline: 36 } as const;
export type Moderation = StoryText & {
  id: string;
  revision: number;
  action: "save" | "approve" | "decline" | "remove" | "pin" | "unpin" | "restore";
};

export function moderationParams(room: string, edit: Moderation) {
  return {
    p_room: room, p_story: edit.id, p_revision: edit.revision, p_action: edit.action,
    p_headline: edit.headline, p_caption: edit.caption, p_byline: edit.byline,
  };
}

export type ScreenChange = { p_layout: ScreenLayout } | { p_paused: boolean } | {p_count:number} | {p_auto:boolean};
// The room fields a screen change sets, so the studio and the preview can show it before the save returns.
export function screenFields(change: ScreenChange): Partial<ScreenSettings> {
  if ("p_layout" in change) return { screen_layout: change.p_layout };
  if ("p_paused" in change) return { rotation_paused: change.p_paused };
  if ("p_count" in change) return { screen_count: change.p_count };
  return { auto_approve: change.p_auto };
}
export type Inbox = {
  capacity?: number;
  noteCapacity?: number;
  readerToken: string;
  analytics?: { room_id: string; wedding_id?: string; mode: "qr_demo" | "live" | "rehearsal" };
  screen: ScreenSettings;
  stories: (Omit<GuestStory, "photo_path"> & { photo?: string; isMessage?: boolean })[];
};

export const readerPath = (token: string) => "/paper/" + token;
export const screenPath = (token: string) => "/screen/" + token;
export const joinPath = (token: string) => "/join/" + token;

export type GuestAvailability = "open" | "paused" | "full";
export type GuestPage = {
  appearance?:Partial<GuestAppearance>;
  game?:{partners:string[];questions:Pick<Question,"id"|"prompt">[]};
  autoApprove?:boolean;
  notesOpen?:boolean;
  opening?:string;
  names: string;
  publication: string;
  date: string;
  language?: GuestRoom["guest_language"];
  hasCover?: boolean;
  note?: string;
  live?: boolean;
  availability: GuestAvailability;
  sample: SampleName | null;
  readerToken: string;
  analytics?: { room_id: string; wedding_id?: string };
  // Photos already in the online newspaper: how many, and a few of the latest to show guests.
  shared?: { count: number; photos: { id: string; photo: string }[] };
};
