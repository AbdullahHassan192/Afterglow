import { weddingCheckout } from "../../checkout/server";
import { guestFailure, GuestError } from "../../guest/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    return Response.json(await weddingCheckout(request), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (!(error instanceof GuestError)) console.error("Guestpaper checkout request failed.", error instanceof Error ? error.name : undefined);
    return guestFailure(error);
  }
}
