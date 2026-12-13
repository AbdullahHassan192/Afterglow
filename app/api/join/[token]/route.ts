import { isUUID } from "../../../guest/shared";
import { guestDatabase, loadGuestPage, guestFailure, submitGuestStory } from "../../../guest/server";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const page = await loadGuestPage((await params).token);
    const receipt = request.headers.get("X-Receipt");
    if (page && isUUID(receipt)) {
      const { data } = await guestDatabase().from("guest_stories").select("id,guest_rooms!inner(join_token)")
        .eq("guest_rooms.join_token",(await params).token).eq("request_id",receipt).eq("status","approved")
        .not("photo_path", "is", null).maybeSingle();
      if (data) Object.assign(page,{storyId:data.id});
    }
    return Response.json(page, { status: page ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return guestFailure(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    await submitGuestStory(token, request);
    return Response.json({ status: "pending" });
  } catch (error) {
    return guestFailure(error);
  }
}
