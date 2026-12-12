import { Readable } from "node:stream";
import { renderToStream } from "@react-pdf/renderer";
import { guestFailure } from "../../guest/server";
import { EditionDocument } from "../../keepsake/document";
import { editionFilename } from "../../keepsake/pagination";
import { loadPrintEdition } from "../../keepsake/server";
import { editionHeaders } from "../../publication/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const credential = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!credential) return Response.json({ error: "Sign in or open the demo editor to preview this paper." }, {
    status: 401, headers: editionHeaders,
  });
  try {
    const issue = await loadPrintEdition(credential, await request.json().catch(() => null));
    const stream = await renderToStream(EditionDocument({ issue }));
    return new Response(Readable.toWeb(stream as Readable) as ReadableStream<Uint8Array>, {
      headers: {
        ...editionHeaders, "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "attachment; filename=Guestpaper.pdf; filename*=UTF-8''" + encodeURIComponent(editionFilename(issue.masthead)),
      },
    });
  } catch (error) {
    return guestFailure(error);
  }
}
