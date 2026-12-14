import { guestFailure } from "../../../../../guest/server";
import { editionHeaders, loadEditionPhoto } from "../../../../../publication/server";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; story: string }> }) {
  try {
    const { token, story } = await params;
    const photo = await loadEditionPhoto(token, story);
    return new Response(photo, { headers: { ...editionHeaders, "Content-Type": photo.type || "image/jpeg", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return guestFailure(error);
  }
}
