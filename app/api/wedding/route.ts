import { guestDatabase, guestFailure, GuestError } from "../../guest/server";
import { isUUID } from "../../guest/shared";

export async function POST(request: Request) {
  try {
    const db = guestDatabase();
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    const user = token && (await db.auth.getUser(token)).data.user;
    if (!user) throw new GuestError("Sign in again to continue.", 401);
    const { weddingId, action, story } = await request.json();
    if (
      !isUUID(weddingId) ||
      !["delete", "reset", "story"].includes(action) ||
      (action === "story" && !isUUID(story))
    )
      throw new GuestError("Check your selection.", 400);
    const { error } = await db.rpc("retire_wedding_data", {
      p_owner: user.id,
      p_wedding: weddingId,
      p_action: action,
      p_story: story ?? null,
    });
    if (error) throw error;
    // The links have been invalidated. Retry previous storage failures on every cleanup.
    const queue = await db.from("retired_photos").select("bucket,path").order("retired_at").limit(500);
    let pending = !!queue.error;
    for (const bucket of ["wedding-covers", "guest-photos"]) {
      const paths = queue.data?.filter((row) => row.bucket === bucket).map((row) => row.path);
      if (!paths?.length) continue;
      const result = await db.storage.from(bucket).remove(paths);
      if (!result.error) await db.from("retired_photos").delete().in("path", paths);
      else pending = true;
    }
    return Response.json({ pending });
  } catch (error) {
    return guestFailure(error);
  }
}
