import { loadGuestPage, guestFailure, submitGuestStory } from "../../../guest/server";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const page = await loadGuestPage((await params).token);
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
