import { guestFailure } from "../../../guest/server";
import { editionHeaders, loadEdition } from "../../../publication/server";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const edition = await loadEdition(token, false, new URL(request.url).searchParams.has("samples"));
    if (!edition) return Response.json({ error: "This paper link is no longer active." }, { status: 404, headers: editionHeaders });
    return Response.json(edition, { headers: editionHeaders });
  } catch (error) {
    return guestFailure(error);
  }
}
