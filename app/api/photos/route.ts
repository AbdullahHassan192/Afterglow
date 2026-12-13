import { Zip, ZipPassThrough } from "fflate";
import { guestDatabase, guestFailure, GuestError } from "../../guest/server";
import { guestPhotoBucket, isUUID } from "../../guest/shared";

export async function POST(request: Request) {
  try {
    const db = guestDatabase();
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const user = token && (await db.auth.getUser(token)).data.user;
    const { weddingId } = await request.json();
    if (!user || !isUUID(weddingId)) throw new GuestError("Sign in to download wedding photos.", 401);
    const wedding = await db
      .from("weddings")
      .select("cover_path")
      .eq("id", weddingId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (wedding.error) throw wedding.error;
    if (!wedding.data) throw new GuestError("Wedding unavailable.", 404);
    const room = await db
      .from("guest_rooms")
      .select("id")
      .eq("wedding_id", weddingId)
      .eq("archived", false)
      .maybeSingle();
    if (room.error) throw room.error;
    const photos: { bucket: string; path: string; name: string }[] = [];
    if (wedding.data.cover_path)
      photos.push({ bucket: "wedding-covers", path: wedding.data.cover_path, name: "Cover.jpg" });
    if (room.data) {
      const { data, error } = await db
        .from("guest_stories")
        .select("photo_path,source_path")
        .eq("room_id", room.data.id)
        .not("photo_path", "is", null)
        .order("created_at");
      if (error) throw error;
      data.forEach((story, index) =>
        photos.push({
          bucket: guestPhotoBucket,
          path: story.source_path ?? story.photo_path,
          name: `Guest photos/Photo-${String(index + 1).padStart(3, "0")}.jpg`,
        }),
      );
    }
    if (!photos.length) throw new GuestError("This wedding has no stored photos yet.", 404);
    let cancelled = false;
    let index = 0;
    let zip: Zip;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        zip = new Zip((error, chunk, done) => {
          if (cancelled) return;
          if (error) controller.error(error);
          else {
            controller.enqueue(chunk);
            if (done) controller.close();
          }
        });
      },
      async pull(controller) {
        if (index === photos.length) {
          zip.end();
          return;
        }
        const photo = photos[index++];
        try {
          const { data, error } = await db.storage.from(photo.bucket).download(photo.path);
          if (error) throw error;
          const bytes = new Uint8Array(await data.arrayBuffer());
          if (cancelled) return;
          const entry = new ZipPassThrough(photo.name);
          zip.add(entry);
          entry.push(bytes, true);
        } catch (error) {
          if (!cancelled) controller.error(error);
        }
      },
      cancel() {
        cancelled = true;
      },
    });
    return new Response(stream, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="Guestpaper-photos.zip"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return guestFailure(error);
  }
}
