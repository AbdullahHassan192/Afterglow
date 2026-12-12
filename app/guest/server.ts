import "server-only";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { couple, dateLine, title } from "../studio/wedding";
import {
  guestPhotoBucket, guestStoryColumns, isUUID, photoBytes, rehearsalLimit, sampleEdition,
  type GuestAvailability, type GuestPage, type GuestRoom, type GuestStory, type SampleName,
} from "./shared";

export function guestDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Guest submissions are not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type Database = ReturnType<typeof guestDatabase>;

export class GuestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function guestFailure(error: unknown) {
  if (error instanceof GuestError) return Response.json({ error: error.message }, { status: error.status });
  return Response.json({ error: "Guestpaper couldn't complete that request. Try again." }, { status: 503 });
}

async function findRoom(db: Database, token: string, role: "join_token" | "editor_token") {
  if (!isUUID(token)) return null;
  const { data, error } = await db.from("guest_rooms").select("*").eq(role, token).maybeSingle<GuestRoom>();
  if (error) throw error;
  if (data?.expires_at && Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}

async function availability(db: Database, room: GuestRoom): Promise<GuestAvailability> {
  if (!room.open) return "paused";
  const { count, error } = await db.from("guest_stories").select("id", { count: "exact", head: true }).eq("room_id", room.id);
  if (error) throw error;
  return (count ?? 0) >= rehearsalLimit ? "full" : "open";
}

export async function loadGuestPage(token: string): Promise<GuestPage | null> {
  if (!isUUID(token)) return null;
  const db = guestDatabase();
  const room = await findRoom(db, token, "join_token");
  if (!room) return null;
  const status = await availability(db, room);
  if (room.sample) {
    const sample = sampleEdition(room.sample);
    return { names: sample.couple, publication: "The " + sample.city + " Wedding Times", date: sample.date, availability: status, sample: room.sample };
  }
  const { data, error } = await db.from("weddings")
    .select("partner_one,partner_two,publication,wedding_date").eq("id", room.wedding_id!).single();
  if (error) throw error;
  return { names: couple(data), publication: title(data), date: dateLine(data.wedding_date), availability: status, sample: null };
}

export async function createDemo(sample: SampleName) {
  const { data, error } = await guestDatabase().rpc("start_guest_demo", { p_sample: sample });
  if (error) throw error;
  const room = data as GuestRoom | null;
  if (!room) throw new GuestError("All demo links are in use. Try again later.", 429);
  return { joinToken: room.join_token, editorToken: room.editor_token!, expiresAt: room.expires_at! };
}

export async function cleanExpiredDemos() {
  const db = guestDatabase();
  const { data: expired, error } = await db.from("guest_rooms").select("id")
    .lte("expires_at", new Date().toISOString()).order("expires_at").limit(5);
  if (error) throw error;
  if (!expired.length) return;
  const ids = expired.map(room => room.id);
  const stories = await db.from("guest_stories").select("photo_path").in("room_id", ids);
  if (stories.error) throw stories.error;
  if (stories.data.length) {
    const removal = await db.storage.from(guestPhotoBucket).remove(stories.data.map(story => story.photo_path));
    if (removal.error) throw removal.error;
  }
  const result = await db.rpc("discard_expired_guest_demos", { p_rooms: ids });
  if (result.error) throw result.error;
}

export async function demoStories(editorToken: string) {
  const db = guestDatabase();
  const room = await findRoom(db, editorToken, "editor_token");
  if (!room) throw new GuestError("This demo has expired. Create a new link to start again.", 404);
  const { data, error } = await db.from("guest_stories").select(guestStoryColumns).eq("room_id", room.id)
    .order("created_at", { ascending: false }).returns<GuestStory[]>();
  if (error) throw error;
  const bucket = db.storage.from(guestPhotoBucket);
  return Promise.all(data.map(async story => {
    const { data } = await bucket.createSignedUrl(story.photo_path, 300);
    const { photo_path, ...summary } = story;
    return { ...summary, photo: data?.signedUrl };
  }));
}

export async function readGuestForm(request: Request) {
  const limit = photoBytes + 16384;
  const invalid = new GuestError("We couldn't read this submission. Choose your photo and try again.", 400);
  const oversized = new GuestError("Choose a smaller photo.", 413);
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data;") || !request.body) throw invalid;
  if (Number(request.headers.get("content-length")) > limit) throw oversized;

  const chunks: Uint8Array[] = [];
  const reader = request.body.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel().catch(() => {});
        throw oversized;
      }
      chunks.push(value);
    }
    return await new Response(Buffer.concat(chunks), { headers: { "content-type": type } }).formData();
  } catch (error) {
    if (error === oversized) throw error;
    throw invalid;
  } finally {
    reader.releaseLock();
  }
}

function textField(form: FormData, name: string, limit: number) {
  const value = form.get(name);
  if (typeof value !== "string" || value.length > limit || value.includes("\0")) {
    throw new GuestError("Check the headline, caption and byline and try again.", 400);
  }
  return value.trim();
}

async function cleanPhoto(file: File) {
  const allowed = ["jpeg", "png", "webp"];
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 24_000_000 });
    const { format } = await source.metadata();
    if (!format || !allowed.includes(format)) throw new Error();
    const jpeg = await source.autoOrient().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#faf8f1" }).jpeg({ quality: 84 }).toBuffer();
    if (jpeg.length > photoBytes) throw new Error();
    return jpeg;
  } catch {
    throw new GuestError("Choose a JPEG, PNG or WebP photo the app can open.", 400);
  }
}

async function existingStory(db: Database, room: string, requestId: string) {
  const { data, error } = await db.from("guest_stories").select("photo_path").eq("room_id", room)
    .eq("request_id", requestId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function submitGuestStory(token: string, request: Request) {
  const missing = new GuestError("This guest link has expired or was replaced.", 404);
  const paused = new GuestError("The couple has paused submissions. You can still save your front page.", 409);
  const full = new GuestError("This guest link has reached its five-story limit. You can still save your front page.", 409);
  if (!isUUID(token)) throw missing;
  const db = guestDatabase();
  const room = await findRoom(db, token, "join_token");
  if (!room) throw missing;
  const form = await readGuestForm(request);
  const requestId = form.get("requestId");
  if (!isUUID(requestId)) throw new GuestError("This draft is missing its submission ID. Reload and try again.", 400);
  if (await existingStory(db, room.id, requestId)) return;
  const status = await availability(db, room);
  if (status === "paused") throw paused;
  if (status === "full") throw full;

  const headline = textField(form, "headline", 72);
  const caption = textField(form, "caption", 155);
  const byline = textField(form, "byline", 36);
  const crop = form.get("crop");
  if (!headline || typeof crop !== "string" || !/^(100|[0-9]{1,2})$/.test(crop)) {
    throw new GuestError("Add a headline and check your crop before you send.", 400);
  }
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size || file.size > photoBytes) {
    throw new GuestError("Choose a photo before you send.", 400);
  }

  const jpeg = await cleanPhoto(file);
  const path = room.id + "/" + crypto.randomUUID() + ".jpg";
  const bucket = db.storage.from(guestPhotoBucket);
  const upload = await bucket.upload(path, jpeg, { contentType: "image/jpeg" });
  if (upload.error) throw upload.error;

  const { data, error } = await db.rpc("record_guest_story", {
    p_token: token, p_request: requestId, p_photo: path, p_headline: headline,
    p_caption: caption, p_byline: byline, p_crop: Number(crop),
  });
  if (data === "saved") return;
  if (error) {
    // A dropped response can follow a successful insert. Keep the referenced photo.
    const existing = await existingStory(db, room.id, requestId);
    if (existing?.photo_path !== path) await bucket.remove([path]);
    if (existing) return;
    throw error;
  }
  await bucket.remove([path]);
  if (data === "duplicate") return;
  if (data === "paused") throw paused;
  if (data === "full") throw full;
  throw missing;
}
