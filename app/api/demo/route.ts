import { after } from "next/server";
import { cleanExpiredDemos, createDemo, demoInbox, guestFailure, removeRetiredPhotos, updateDemo } from "../../guest/server";
import { isSampleName } from "../../guest/shared";

function editorKey(request: Request) {
  return request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
}

export async function POST(request: Request) {
  try {
    const sample = new URL(request.url).searchParams.get("sample");
    if (!isSampleName(sample)) return Response.json({ error: "Choose a sample wedding." }, { status: 400 });
    after(async () => {
      try { await cleanExpiredDemos(); await removeRetiredPhotos(); }
      catch { console.error("Couldn't clean expired Guestpaper demos."); }
    });
    return Response.json(await createDemo(sample), { status: 201 });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function GET(request: Request) {
  try {
    return Response.json(await demoInbox(editorKey(request)), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const input = await request.json().catch(() => null);
    await updateDemo(editorKey(request), input);
    return new Response(null, { status: 204 });
  } catch (error) {
    return guestFailure(error);
  }
}
