import { guestDatabase, guestFailure, GuestError, removeRetiredPhotos } from "../../guest/server";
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
    return Response.json({ pending: await removeRetiredPhotos(db) });
  } catch (error) {
    return guestFailure(error);
  }
}
