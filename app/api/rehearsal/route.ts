import { after } from "next/server";
import {
  cleanExpiredDemos,
  cleanPhoto,
  demoInbox,
  editorRoom,
  guestDatabase,
  GuestError,
  guestFailure,
  readGuestForm,
  removeRetiredPhotos,
} from "../../guest/server";
import { isUUID, photoBytes } from "../../guest/shared";
import type { RehearsalDeskData } from "../../studio/rehearsal";
import type { Wedding } from "../../studio/wedding";

const headers = { "Cache-Control": "private, no-store" };
const columns =
  "id,partner_one,partner_two,wedding_date,publication,venue,opening_story,editor_note,cover_path,crop,revision";
const credential = (request: Request) => request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? "";

function field(value: unknown, limit: number) {
  if (typeof value !== "string" || value.length > limit || value.includes("\0"))
    throw new GuestError("Check your wedding details and try again.", 400);
  return value.trim();
}

// A wedding date is optional. Blank means "not set yet" and is stored as null, never guessed.
function weddingDate(value: string) {
  if (!value) return null;
  const date = new Date(value + "T00:00:00Z");
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date.getUTCFullYear() >= 1900 &&
    date.getUTCFullYear() <= 2200;
  if (!valid) throw new GuestError("Enter both names and a valid wedding date.", 400);
  return value;
}

// Names, date, title and venue from Before → Details.
function weddingDetails(input: Record<string, unknown>) {
  const details = {
    partner_one: field(input.partner_one, 36),
    partner_two: field(input.partner_two, 36),
    wedding_date: weddingDate(field(input.wedding_date ?? "", 10)),
    publication: field(input.publication ?? "", 60),
    venue: field(input.venue ?? "", 64),
  };
  if (!details.partner_one || !details.partner_two) throw new GuestError("Enter both names and a valid wedding date.", 400);
  return details;
}

export async function POST(request: Request) {
  try {
    const editor = credential(request);
    const form = await readGuestForm(request);
    const id = form.get("id");
    if (!isUUID(id) || !isUUID(editor)) throw new GuestError("Reload the wedding editor and try again.", 400);
    const details = {
      partner_one: field(form.get("partner_one"), 36),
      partner_two: field(form.get("partner_two"), 36),
      wedding_date: weddingDate(field(form.get("wedding_date"), 10)),
      publication: field(form.get("publication"), 60) || null,
      venue: field(form.get("venue"), 64),
      opening_story: field(form.get("opening_story"), 280),
      editor_note: field(form.get("editor_note"), 155),
      crop: Number(form.get("crop") ?? 50),
    };
    if (
      !details.partner_one ||
      !details.partner_two ||
      !Number.isInteger(details.crop) ||
      details.crop < 0 ||
      details.crop > 100
    )
      throw new GuestError("Enter both names and a valid wedding date.", 400);

    const file = form.get("cover");
    if (file !== null && (!(file instanceof File) || !file.size || file.size > photoBytes))
      throw new GuestError("Choose a cover photo up to 3 MB.", 400);
    const cover = file instanceof File ? await cleanPhoto(file) : null;
    const db = guestDatabase();
    const path = cover ? "rehearsal/" + id + "/" + crypto.randomUUID() + ".jpg" : null;
    const { data: room, error } = await db.rpc("start_open_rehearsal", {
      p_id: id,
      p_editor: editor,
      p_details: details,
      p_cover: path,
    });
    if (error) throw error;
    after(async () => {
      try {
        await cleanExpiredDemos();
        await removeRetiredPhotos();
      } catch {
        console.error("Could not clean expired rehearsals.");
      }
    });
    if (!room) throw new GuestError("Could not start a new rehearsal. Try again later.", 409);
    if (cover) {
      const wedding = await db.from("weddings").select("cover_path").eq("id", id).single();
      if (wedding.error) throw wedding.error;
      if (wedding.data.cover_path) {
        const bucket = db.storage.from("wedding-covers");
        const upload = await bucket.upload(wedding.data.cover_path, cover, { contentType: "image/jpeg" });
        if (upload.error && !!(await bucket.info(wedding.data.cover_path)).error) throw upload.error;
      }
    }
    return Response.json({ weddingId: id, expiresAt: room.expires_at }, { status: 201, headers });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function GET(request: Request) {
  try {
    const db = guestDatabase();
    const editor = credential(request);
    const room = await editorRoom(db, editor);
    if (!room.wedding_id || room.sample) throw new GuestError("This rehearsal has expired.", 404);
    const [inbox, { data: wedding, error }, saved] = await Promise.all([
      demoInbox(editor, db, room),
      db.from("weddings").select(columns).eq("id", room.wedding_id).single<Wedding>(),
      db.from("newspaper_layouts").select("layout").eq("wedding_id", room.wedding_id).maybeSingle<{ layout: object }>(),
    ]);
    if (error) throw error;
    const { id, join_token, reader_token, expires_at, open, guest_style, projector_style, screen_interval, screen_scene, questions, tallies,
      sample_tallies, show_samples, capacity } = room;
    const desk: RehearsalDeskData = {
      // The client treats "" as "no date yet".
      wedding: { ...wedding, wedding_date: wedding.wedding_date ?? "" },
      // Without a saved layout the editor starts from an automatic one.
      layout: saved.error ? null : (saved.data?.layout ?? null),
      inbox,
      room: { id, join_token, reader_token, expires_at, open, guest_style, projector_style, screen_interval, screen_scene, questions, tallies,
        sample_tallies, show_samples, capacity },
    };
    return Response.json(desk, { headers });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const db = guestDatabase();
    const editor = credential(request);
    const room = await editorRoom(db, editor);
    if (!room.wedding_id || room.sample) throw new GuestError("This rehearsal has expired.", 404);
    const { action, ...input } = await request.json();
    if (action === "presentation") {
      const {error} = await db.rpc("save_presentation", {
        p_room:room.id, p_editor:editor, p_kind:input.kind, p_settings:input.settings,
      });
      if(error) throw new GuestError("Could not save these settings.",400);
    } else if (action === "details" || action === "step") {
      const details = action === "details" ? weddingDetails(input) : null;
      const step = action === "step" && (input.step === 1 || input.step === -1) ? input.step : null;
      if (action === "step" && !step) throw new GuestError("Check your changes and try again.", 400);
      const { data, error } = await db.rpc("edit_open_rehearsal", { p_editor: editor, p_details: details, p_step: step });
      // The weddings table rejects blank names, long fields and dates out of range.
      if (error && ["23514", "22007", "22008", "23502"].includes(error.code))
        throw new GuestError("Enter both names and a valid wedding date.", 400);
      if (error) throw error;
      if (!data) throw new GuestError("This rehearsal has expired.", 404);
    } else if (action === "layout") {
      const layout = input.layout;
      if (!layout || typeof layout !== "object" || Array.isArray(layout) || JSON.stringify(layout).length > 200_000)
        throw new GuestError("This newspaper is too large to save.", 400);
      const { data, error } = await db.rpc("save_open_rehearsal_layout", { p_editor: editor, p_layout: layout });
      if (error) throw error;
      if (!data) throw new GuestError("This rehearsal has expired.", 404);
    } else if (action === "samples") {
      if (typeof input.show !== "boolean") throw new GuestError("Check your changes and try again.", 400);
      const { error } = await db.rpc("set_sample_content", { p_room: room.id, p_show: input.show, p_editor: editor });
      if (error) throw error;
    } else if (action === "game") {
      const { error } = await db.rpc("configure_reception", {
        p_room: room.id,
        p_editor: editor,
        p_questions: input.questions,
      });
      if (error) throw new GuestError("Check your questions and answers before saving.", 400);
    } else {
      const settings =
        action === "welcome"
          ? { p_note: field(input.note, 155), p_opening: field(input.opening, 280) }
          : action === "submissions" && typeof input.open === "boolean"
            ? { p_open: input.open }
            : action === "timing" && Number.isInteger(input.seconds) && input.seconds >= 5 && input.seconds <= 60
              ? { p_interval: input.seconds }
              : action === "scene" && ["stories", "join", "intermission"].includes(input.scene)
                ? { p_scene: input.scene }
                : null;
      if (!settings) throw new GuestError("Check your changes and try again.", 400);
      const { data, error } = await db.rpc("update_open_rehearsal", { p_editor: editor, ...settings });
      if (error) throw error;
      if (!data) throw new GuestError("This rehearsal has expired.", 404);
    }
    return new Response(null, { status: 204, headers });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function PUT(request: Request) {
  try {
    const db = guestDatabase();
    const token = credential(request);
    const user = token && (await db.auth.getUser(token)).data.user;
    if (!user) throw new GuestError("Sign in to keep your rehearsal and open checkout.", 401);
    const { weddingId, editor } = await request.json();
    if (!isUUID(weddingId) || !isUUID(editor))
      throw new GuestError("Reopen your rehearsal in its original browser.", 400);
    const { data, error } = await db.rpc("claim_open_rehearsal", {
      p_id: weddingId,
      p_editor: editor,
      p_owner: user.id,
    });
    if (error) throw error;
    if (!data) throw new GuestError("This rehearsal has expired or belongs to another account.", 404);
    return new Response(null, { status: 204, headers });
  } catch (error) {
    return guestFailure(error);
  }
}
