import { timingSafeEqual } from "node:crypto";
import { drainAnalytics } from "../../../analytics/outbox";
import { analyticsSettings } from "../../../analytics/server";
import { guestDatabase } from "../../../guest/server";

export async function GET(request: Request) {
  const settings = analyticsSettings();
  const secret = process.env.CRON_SECRET;
  if (!secret || !settings) return new Response(null, { status: 404 });
  const expected = Buffer.from("Bearer " + secret);
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return new Response(null, { status: 401 });
  try {
    return Response.json(await drainAnalytics(guestDatabase(), settings), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
