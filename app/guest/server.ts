import "server-only";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { analyticsConfigured } from "../analytics/events";
import { scheduleAnalyticsDrain } from "../analytics/outbox";
import { requestAnalytics } from "../analytics/server";
import { couple, dateLine, title } from "../studio/wedding";
import {
  guestPhotoBucket, guestStoryColumns, isLiveCapacity, isUUID, photoBytes, rehearsalLimit, sampleEdition,
  screenLayouts, moderationParams, samplePhotoUrl, samplePublication, storyTextLimits, visibleStories,
  type GuestAvailability, type GuestPage, type GuestRoom, type GuestStory, type Inbox, type Moderation, type SampleName,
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
  const headers = { "Cache-Control": "private, no-store" };
  if (error instanceof GuestError) return Response.json({ error: error.message }, { status: error.status, headers });
  return Response.json({ error: "Afterglow couldn't complete that request. Try again." }, { status: 503, headers });
}

async function findRoom(db: Database, token: string, role: "join_token" | "editor_token" | "helper_token") {
  if (!isUUID(token)) return null;
  const { data, error } = await db.from("guest_rooms").select("*").eq("archived",false).eq(role, token).maybeSingle<GuestRoom>();
  if (error) throw error;
  if (data?.expires_at && Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}

async function availability(db: Database, room: GuestRoom, kind?: "photo" | "note"): Promise<GuestAvailability> {
  if (!room.open) return "paused";
  let query = db.from("guest_stories").select("id", { count: "exact", head: true }).eq("room_id", room.id).eq("sample", false);
  if (room.note_capacity && kind) {
    query = kind === "note" ? query.is("photo_path", null) : query.not("photo_path", "is", null);
  }
  const { count, error } = await query;
  if (error) throw error;
  const limit = (kind === "note" ? room.note_capacity : undefined) ?? room.capacity ?? rehearsalLimit;
  return (count ?? 0) >= limit ? "full" : "open";
}

export async function loadGuestPage(token: string): Promise<GuestPage | null> {
  if (!isUUID(token)) return null;
  const db = guestDatabase();
  const room = await findRoom(db, token, "join_token");
  if (!room) return null;
  const [status, notes] = await Promise.all([
    availability(db, room, "photo"),
    room.note_capacity ? availability(db, room, "note") : undefined,
  ]);
  const analytics = analyticsConfigured ? { room_id: room.id, wedding_id: room.wedding_id ?? undefined } : undefined;
  if (room.sample) {
    const sample = sampleEdition(room.sample);
    return { names: sample.couple, publication: samplePublication(sample.city), date: sample.date,
      availability: status, autoApprove:room.auto_approve, sample: room.sample, readerToken: room.reader_token, analytics };
  }
  const { data, error } = await db.from("weddings")
    .select("partner_one,partner_two,publication,wedding_date,opening_story,editor_note,cover_path").eq("id", room.wedding_id!).single();
  if (error) throw error;
  const shared = await sharedPhotos(db, room.reader_token);
  return { shared, names: couple(data), publication: title(data), date: data.wedding_date ? dateLine(data.wedding_date) : "",
    availability: status, notesOpen:notes===undefined?undefined:notes==="open", appearance:room.guest_style, opening:data.opening_story, autoApprove:room.auto_approve,game:{partners:[data.partner_one,data.partner_two],questions:(room.questions??[]).map(({id,prompt})=>({id,prompt}))},language:room.guest_language, live:isLiveCapacity(room.capacity), hasCover:!!data.cover_path, note: data.editor_note, sample: null, readerToken: room.reader_token, analytics };
}

// The approved photos anyone with the newspaper link can already see, read the same way as the reader.
async function sharedPhotos(db: Database, readerToken: string): Promise<GuestPage["shared"]> {
  try {
    const { data } = await db.rpc("read_guest_edition", { p_token: readerToken, p_samples: false });
    const stories = ((data as { stories?: { id: string; photo_path: string | null }[] } | null)?.stories ?? []).filter(
      (story): story is { id: string; photo_path: string } => !!story.photo_path,
    );
    return {
      count: stories.length,
      photos: stories.slice(0, 4).map((story) => ({
        id: story.id,
        photo: samplePhotoUrl(story.photo_path) ?? "/api/paper/" + readerToken + "/photo/" + story.id,
      })),
    };
  } catch {
    // The guest page still works without the strip.
    return undefined;
  }
}

export async function createDemo(sample: SampleName) {
  const { data, error } = await guestDatabase().rpc("start_guest_demo", { p_sample: sample });
  if (error) throw error;
  const room = data as GuestRoom | null;
  if (!room) throw new GuestError("All sample links are in use. Try again in a few minutes.", 429);
  return { joinToken: room.join_token, editorToken: room.editor_token!, expiresAt: room.expires_at!, readerToken: room.reader_token,
    roomId: analyticsConfigured ? room.id : undefined };
}

export async function cleanExpiredDemos() {
  const db = guestDatabase();
  const { data: expired, error } = await db.from("guest_rooms").select("id")
    .lte("expires_at", new Date().toISOString()).order("expires_at").limit(5);
  if (error) throw error;
  if (!expired.length) return;
  const result = await db.rpc("discard_expired_guest_demos", { p_rooms: expired.map(room => room.id) });
  if (result.error) throw result.error;
}

export async function removeRetiredPhotos(db = guestDatabase()) {
  const queue = await db.from("retired_photos").select("bucket,path").order("retired_at").limit(500);
  let pending = !!queue.error;
  for (const bucket of ["wedding-covers", "guest-photos"]) {
    const paths = queue.data?.filter(row => row.bucket === bucket).map(row => row.path);
    if (!paths?.length) continue;
    const removed = await db.storage.from(bucket).remove(paths);
    if (removed.error) pending = true;
    else {
      const deleted = await db.from("retired_photos").delete().eq("bucket", bucket).in("path", paths);
      if (deleted.error) pending = true;
    }
  }
  return pending;
}

export async function editorRoom(db: Database, editorToken: string) {
  const room = await findRoom(db, editorToken, "editor_token");
  if (!room) throw new GuestError("This link has expired or is no longer active.", 404);
  return room;
}

async function reviewRoom(db: Database, token: string) {
  const room = await findRoom(db, token, "editor_token") ?? await findRoom(db, token, "helper_token");
  if (!room) throw new GuestError("This review link has expired or been revoked.", 404);
  return room;
}

export async function demoInbox(editorToken: string, db = guestDatabase(), existing?: GuestRoom): Promise<Inbox> {
  const room = existing ?? await reviewRoom(db, editorToken);
  const result = await db.from("guest_stories").select(guestStoryColumns).eq("room_id", room.id)
    .order("created_at", { ascending: false }).returns<GuestStory[]>();
  if (result.error) throw result.error;
  // Sample content the couple has hidden stays out of the review list.
  const data = visibleStories(result.data, room.show_samples !== false);
  const bucket = db.storage.from(guestPhotoBucket);
  const paths = data.flatMap(story => story.photo_path && !story.sample ? [story.photo_path] : []);
  const urls = paths.length ? (await bucket.createSignedUrls(paths, 300)).data : [];
  const photos = new Map(urls?.map(photo => [photo.path, photo.signedUrl]));
  return {
    readerToken: room.reader_token, capacity: room.capacity, noteCapacity: room.note_capacity,
    analytics: analyticsConfigured ? { room_id: room.id, wedding_id: room.wedding_id ?? undefined, mode: room.sample ? "qr_demo" : isLiveCapacity(room.capacity) ? "live" : "rehearsal" } : undefined,
    screen: { projector_style:room.projector_style, screen_count:room.screen_count,auto_approve:room.auto_approve,screen_layout: room.screen_layout, rotation_paused: room.rotation_paused },
    stories: data.map(({ photo_path, ...story }) => ({ ...story, isMessage: photo_path === null,
      photo: photo_path ? samplePhotoUrl(photo_path) ?? photos.get(photo_path) ?? undefined : undefined })),
  };
}

export async function updateDemo(editorToken: string, input: unknown) {
  const db = guestDatabase();
  const room = await reviewRoom(db, editorToken);
  const invalid = new GuestError("Check your changes and try again.", 400);
  if (!input || typeof input !== "object" || !("action" in input)) throw invalid;
  const settings=input as Record<string,unknown>;
  const control = settings.action==="layout" && typeof settings.layout==="string" && Object.hasOwn(screenLayouts,settings.layout)?{p_layout:settings.layout}
    :settings.action==="rotation"&&typeof settings.paused==="boolean"?{p_paused:settings.paused}
    :settings.action==="count"&&Number.isInteger(settings.count)?{p_count:settings.count}
    :settings.action==="approval"&&typeof settings.auto==="boolean"?{p_auto:settings.auto}:null;
  if(control){
    const rpc=room.sample&&("p_layout" in control||"p_paused" in control)?"set_guest_screen":"configure_reception";
    const {error}=await db.rpc(rpc,{p_room:room.id,p_editor:editorToken,...control});
    if(error)throw error;
    return;
  }
  const edit = input as Moderation;
  if (!["save", "approve", "decline", "remove", "restore", "pin", "unpin"].includes(edit.action) || !isUUID(edit.id)
    || !Number.isInteger(edit.revision) || edit.revision < 1 || edit.revision > 2147483647
    || Object.entries(storyTextLimits).some(([key, limit]) => {
      const value = edit[key as keyof typeof storyTextLimits];
      return typeof value !== "string" || value.length > limit || value.includes("\0");
    }) || !edit.headline.trim()) throw invalid;
  const { data, error } = await db.rpc("moderate_guest_story", { ...moderationParams(room.id, edit), p_editor: editorToken });
  if (error) throw error;
  if (!data) throw new GuestError("This story changed in another tab. Reopen it to see the latest version.", 409);
}

export async function readGuestForm(request: Request) {
  const limit = 4 * 1024 * 1024 + 16384;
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

export async function cleanPhoto(file: File) {
  const allowed = ["jpeg", "png", "webp"];
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 24_000_000 });
    const { format } = await source.metadata();
    if (!format || !allowed.includes(format)) throw new Error();
    const jpeg = await source.autoOrient().resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true })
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
  const paused = new GuestError("The couple has paused submissions.", 409);
  const full = new GuestError("The couple has reached their submission limit.", 409);
  if (!isUUID(token)) throw missing;
  const db = guestDatabase();
  const room = await findRoom(db, token, "join_token");
  if (!room) throw missing;
  const form = await readGuestForm(request);
  const requestId = form.get("requestId");
  if (!isUUID(requestId)) throw new GuestError("This draft is missing its submission ID. Reload and try again.", 400);
  if (await existingStory(db, room.id, requestId)) return;
  const status = await availability(db, room, form.get("kind") === "message" ? "note" : "photo");
  if (status === "paused") throw paused;
  if (status === "full") throw full;

  if (form.get("kind") === "message") {
    const caption = textField(form, "caption", storyTextLimits.caption);
    const byline = textField(form, "byline", storyTextLimits.byline);
    if (!caption) throw new GuestError("Write a message before sending it.", 400);
    const { data, error } = await db.rpc("record_guest_story", {
      p_token: token, p_request: requestId, p_photo: null, p_headline: "Guest message", p_caption: caption, p_byline: byline, p_crop: 50,
    });
    if (error) throw error;
    if (data === "saved" || data === "duplicate") return;
    if (data === "paused") throw paused;
    if (data === "full") throw full;
    throw missing;
  }

  const headline = textField(form, "headline", storyTextLimits.headline);
  const caption = textField(form, "caption", storyTextLimits.caption);
  const byline = textField(form, "byline", storyTextLimits.byline);
  const crop = form.get("crop");
  if (!headline || typeof crop !== "string" || !/^(100|[0-9]{1,2})$/.test(crop)) {
    throw new GuestError("Add a headline and check your crop before you send.", 400);
  }
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size || file.size > photoBytes) {
    throw new GuestError("Choose a photo before you send.", 400);
  }

  const original=form.get("sourcePhoto");
  if(original!==null && (!(original instanceof File)||!original.size||original.size>photoBytes))
    throw new GuestError("Choose a smaller source photo.",400);
  const jpeg = await cleanPhoto(file);
  const source=original instanceof File?await cleanPhoto(original):null;
  const path = room.id + "/" + crypto.randomUUID() + ".jpg";
  const bucket = db.storage.from(guestPhotoBucket);
  const upload = await bucket.upload(path, jpeg, { contentType: "image/jpeg" });
  if (upload.error) throw upload.error;

  const sourcePath=source?path.replace(/\.jpg$/,"-source.jpg"):null;
  const paths=sourcePath?[path,sourcePath]:[path];
  if(sourcePath && source){
    try{
      const result=await bucket.upload(sourcePath,source,{contentType:"image/jpeg"});
      if(result.error)throw result.error;
    }catch(error){await bucket.remove(paths);throw error;}
  }
  const input = {
    p_token: token, p_request: requestId, p_photo: path, p_headline: headline,
    p_caption: caption, p_byline: byline, p_crop: Number(crop), p_source:sourcePath,
  };
  const measurement = requestAnalytics(request);
  let result = measurement ? await db.rpc("record_guest_story_measured", { ...input,
    p_environment: measurement.settings.environment, p_browser: measurement.browserId,
    p_visit: measurement.visitId, p_attempt: measurement.attemptId,
  }) : await db.rpc("record_guest_story_with_source", input);
  if (measurement && result.error?.code === "PGRST202") result = await db.rpc("record_guest_story_with_source", input);
  if (measurement && !result.error) scheduleAnalyticsDrain(db);
  const { data, error } = result;
  if (data === "saved") return;
  if (error) {
    // A dropped response can follow a successful insert. Keep the referenced photo.
    const existing = await existingStory(db, room.id, requestId);
    if (existing?.photo_path !== path) await bucket.remove(paths);
    if (existing) return;
    throw error;
  }
  await bucket.remove(paths);
  if (data === "duplicate") return;
  if (data === "paused") throw paused;
  if (data === "full") throw full;
  throw missing;
}
