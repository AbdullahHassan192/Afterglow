import { editions } from "../editions";

export const sampleNames = ["lahore", "brooklyn", "tuscany"] as const;
export type SampleName = (typeof sampleNames)[number];
export const rehearsalLimit = 5;
export const guestPhotoBucket = "guest-photos";
export const photoBytes = 3 * 1024 * 1024;

export function sampleEdition(sample: SampleName) {
  return editions[sampleNames.indexOf(sample)];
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

export type GuestRoom = {
  id: string;
  join_token: string;
  editor_token: string | null;
  expires_at: string | null;
  wedding_id: string | null;
  sample: SampleName | null;
  open: boolean;
};

export type GuestStory = {
  id: string;
  headline: string;
  caption: string;
  byline: string;
  created_at: string;
  status: "pending" | "approved" | "declined" | "removed";
  photo_path: string;
};

export const guestStoryColumns = "id,headline,caption,byline,created_at,status,photo_path";

export type GuestAvailability = "open" | "paused" | "full";
export type GuestPage = {
  names: string;
  publication: string;
  date: string;
  availability: GuestAvailability;
  sample: SampleName | null;
};
