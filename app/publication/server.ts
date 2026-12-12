import "server-only";

import { imagePath } from "../editions";
import { guestDatabase, GuestError } from "../guest/server";
import { guestPhotoBucket, isUUID, sampleEdition, samplePublication, type GuestRoom } from "../guest/shared";
import { couple, dateLine, title, type Wedding } from "../studio/wedding";
import type { PublishedEdition, PublishedStory } from "./edition";

type EditionRecord = Pick<GuestRoom, "join_token" | "sample" | "screen_layout" | "rotation_paused"> & {
  wedding: Omit<Wedding, "id" | "revision"> | null;
  stories: (Omit<PublishedStory, "photo"> & { photo_path: string })[];
};

export const editionHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

async function editionRecord(db: ReturnType<typeof guestDatabase>, token: string) {
  const { data, error } = await db.rpc("read_guest_edition", { p_token: token });
  if (error) throw error;
  return data as EditionRecord | null;
}

export async function loadEdition(token: string): Promise<PublishedEdition | null> {
  if (!isUUID(token)) return null;
  const record = await editionRecord(guestDatabase(), token);
  if (!record) return null;
  const photoRoute = "/api/paper/" + token + "/photo/";
  const stories = record.stories.map(({ photo_path, ...story }) => ({ ...story, photo: photoRoute + story.id }));
  const settings = { screen_layout: record.screen_layout, rotation_paused: record.rotation_paused, joinToken: record.join_token };
  if (record.sample) {
    const sample = sampleEdition(record.sample);
    const opening = sample.stories[0];
    return {
      ...settings, names: sample.couple, masthead: samplePublication(sample.city), date: sample.date,
      venue: sample.city, mode: "Demo wedding", editorNote: "", stories,
      opening: { id: "opening", headline: opening.headline, caption: opening.caption, byline: opening.by,
        photo: imagePath(opening.photo), crop: opening.y },
    };
  }
  const wedding = record.wedding!;
  const names = couple(wedding);
  return {
    ...settings, names, masthead: title(wedding), date: dateLine(wedding.wedding_date),
    venue: wedding.venue, mode: "Rehearsal", editorNote: wedding.editor_note, stories,
    opening: wedding.opening_story || wedding.cover_path ? {
      id: "opening", headline: "Celebrating " + names, caption: wedding.opening_story, byline: "",
      photo: wedding.cover_path ? photoRoute + "opening?v=" + wedding.cover_path.split("/").at(-1) : null,
      crop: wedding.crop,
    } : null,
  };
}

export async function loadEditionPhoto(token: string, storyId: string) {
  const missing = new GuestError("This photo isn't in the published paper.", 404);
  if (!isUUID(token) || (storyId !== "opening" && !isUUID(storyId))) throw missing;
  const db = guestDatabase();
  const record = await editionRecord(db, token);
  const cover = storyId === "opening";
  const path = cover ? record?.wedding?.cover_path : record?.stories.find(story => story.id === storyId)?.photo_path;
  if (!path) throw missing;
  const { data, error } = await db.storage.from(cover ? "wedding-covers" : guestPhotoBucket).download(path);
  if (error) throw error;
  return data;
}
