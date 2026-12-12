import { after } from "next/server";
import { cleanExpiredDemos, createDemo, demoStories, guestFailure } from "../../guest/server";
import { isSampleName } from "../../guest/shared";

export async function POST(request: Request) {
  try {
    const sample = new URL(request.url).searchParams.get("sample");
    if (!isSampleName(sample)) return Response.json({ error: "Choose a sample wedding." }, { status: 400 });
    after(async () => {
      try { await cleanExpiredDemos(); }
      catch { console.error("Couldn't clean expired Guestpaper demos."); }
    });
    return Response.json(await createDemo(sample), { status: 201 });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function GET(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    return Response.json(await demoStories(token), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return guestFailure(error);
  }
}
