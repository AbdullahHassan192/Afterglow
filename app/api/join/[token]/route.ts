import { guestFailure, submitGuestStory } from "../../../guest/server";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    await submitGuestStory(token, request);
    return Response.json({ status: "pending" });
  } catch (error) {
    return guestFailure(error);
  }
}
