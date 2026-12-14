import { after } from "next/server";
import {
  cleanPhoto,
  editorRoom,
  guestDatabase,
  GuestError,
  guestFailure,
  readGuestForm,
  removeRetiredPhotos,
} from "../../../guest/server";
import { photoBytes } from "../../../guest/shared";

const headers = { "Cache-Control": "private, no-store" };

// Adds or replaces a rehearsal's cover photo. The previous cover is retired by the database.
export async function POST(request: Request) {
  try {
    const editor = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? "";
    const db = guestDatabase();
    const room = await editorRoom(db, editor);
    if (!room.wedding_id || room.sample) throw new GuestError("This rehearsal has expired.", 404);
    const form = await readGuestForm(request);
    const file = form.get("cover");
    const crop = Number(form.get("crop") ?? 50);
    if (!Number.isInteger(crop) || crop < 0 || crop > 100) throw new GuestError("Check the crop and try again.", 400);
    if (!(file instanceof File) || !file.size || file.size > photoBytes)
      throw new GuestError("Choose a cover photo up to 3 MB.", 400);
    const cover = await cleanPhoto(file);
    const path = "rehearsal/" + room.wedding_id + "/" + crypto.randomUUID() + ".jpg";
    const bucket = db.storage.from("wedding-covers");
    const upload = await bucket.upload(path, cover, { contentType: "image/jpeg" });
    if (upload.error) throw upload.error;
    const { data, error } = await db.rpc("set_rehearsal_cover", { p_editor: editor, p_cover: path, p_crop: crop });
    if (error || !data) {
      await bucket.remove([path]);
      if (error) throw error;
      throw new GuestError("This rehearsal has expired.", 404);
    }
    after(async () => {
      try {
        await removeRetiredPhotos(db);
      } catch {
        console.error("Could not remove a replaced rehearsal cover.");
      }
    });
    return new Response(null, { status: 204, headers });
  } catch (error) {
    return guestFailure(error);
  }
}
