import "server-only";
import { analyticsConfigured } from "../analytics/events";

import { imagePath } from "../editions";
import { guestDatabase, GuestError } from "../guest/server";
import { guestPhotoBucket, isLiveCapacity, isUUID, sampleEdition, samplePhotoUrl, samplePublication, type GuestRoom } from "../guest/shared";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { couple, dateLine, title, type Wedding } from "../studio/wedding";
import type { PublishedEdition, PublishedStory } from "./edition";

type EditionWedding = Omit<Wedding, "id" | "revision">;

type EditionRecord = Pick<GuestRoom, "join_token" | "sample" | "guest_language"> & import("../guest/shared").ScreenSettings & {
  capacity?: number;
  availability: PublishedEdition["availability"];
  sample_preview?: boolean;
  wedding: EditionWedding | null;
  stories: (Omit<PublishedStory, "photo"> & { photo_path: string })[];
};

export const editionHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function editionRecord(db: ReturnType<typeof guestDatabase>, token: string, samples = false) {
  const { data, error } = await db.rpc("read_guest_edition", { p_token: token, p_samples: samples });
  if (error) throw error;
  return data as EditionRecord | null;
}

// samples: the couple's own projector preview of a live wedding, which may include sample content.
export async function loadEdition(token: string, initial = false, samples = false): Promise<PublishedEdition | null> {
  if (!isUUID(token)) return null;
  const db = guestDatabase();
  const record = await editionRecord(db, token, samples);
  if (!record) return null;
  let analytics: PublishedEdition["analytics"];
  if (initial && analyticsConfigured) {
    try {
      const { data: room } = await db.from("guest_rooms").select("id,wedding_id").eq("reader_token", token).eq("archived", false).maybeSingle();
      if (room) analytics = { room_id: room.id, wedding_id: room.wedding_id ?? undefined };
    } catch { /* A missing measurement context does not block the paper. */ }
  }
  const { screen_layout, projector_style, screen_count, rotation_paused, screen_interval, screen_scene, screen_step, guest_language, join_token: joinToken } = record;
  return { ...describeEdition(record, (id, path) => samplePhotoUrl(path) ?? "/api/paper/" + token + "/photo/" + id +
    (id === "opening" ? "?v=" + path.split("/").at(-1) : "")), samplePreview: !!record.sample_preview, screen_layout, projector_style, screen_count, rotation_paused, screen_interval, screen_scene, screen_step, language:guest_language, joinToken, availability: record.availability, analytics };
}

export function describeEdition(record: Pick<EditionRecord, "sample" | "wedding" | "stories" | "capacity">, photo: (id: string, path: string) => string) {
  const stories = record.stories.map(({ photo_path, ...story }) => ({ ...story, photo: photo(story.id, photo_path) }));
  if (record.sample) {
    const sample = sampleEdition(record.sample);
    const opening = sample.stories[0];
    return {
      names: sample.couple, masthead: samplePublication(sample.city), date: sample.date,
      venue: sample.city, mode: "Demo wedding" as const, editorNote: "", stories,
      opening: { id: "opening", headline: opening.headline, caption: opening.caption, byline: opening.by,
        photo: imagePath(opening.photo), crop: opening.y },
    };
  }
  const wedding = record.wedding!;
  const names = couple(wedding);
  return {
    names, masthead: title(wedding), date: dateLine(wedding.wedding_date),
    venue: wedding.venue, mode: isLiveCapacity(record.capacity)?"Live" as const:"Rehearsal" as const, editorNote: wedding.editor_note, stories,
    opening: wedding.opening_story || wedding.cover_path ? {
      id: "opening", headline: names + " tie the knot", caption: wedding.opening_story, byline: "",
      photo: wedding.cover_path ? photo("opening", wedding.cover_path) : null,
      crop: wedding.crop,
    } : null,
  };
}

export async function loadEditionPhoto(token: string, storyId: string) {
  const missing = new GuestError("This photo isn't in the published paper.", 404);
  if (!isUUID(token) || (storyId !== "opening" && !isUUID(storyId))) throw missing;
  const db = guestDatabase();
  const cover = storyId === "opening";
  const { data: path, error: lookupError } = await db.rpc("edition_photo", { p_token: token, p_story: cover ? null : storyId });
  if (lookupError) throw lookupError;
  if (!path) throw missing;
  const sample = samplePhotoUrl(path);
  if (sample) return new Blob([await readFile(publicFile(sample))], { type: "image/webp" });
  const { data, error } = await db.storage.from(cover ? "wedding-covers" : guestPhotoBucket).download(path);
  if (error) throw error;
  return data;
}

export const publicFile = (url: string) => path.join(process.cwd(), "public", ...url.split("/").filter(Boolean));
