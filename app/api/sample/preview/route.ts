import { renderToBuffer } from "@react-pdf/renderer";
import { guestFailure, GuestError } from "../../../guest/server";
import { isSampleName } from "../../../guest/shared";
import { EditionDocument } from "../../../keepsake/document";
import { editionFilename } from "../../../keepsake/pagination";
import { samplePrintEdition } from "../../../keepsake/server";

export const runtime = "nodejs";

async function readSample(request: Request) {
  const invalid = new GuestError("Choose a sample wedding and try again.", 400);
  const reader = request.body?.getReader();
  if (!reader) throw invalid;
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8192) {
        await reader.cancel();
        throw new GuestError("This sample is too long. Shorten the text and try again.", 413);
      }
      json += decoder.decode(value, { stream: true });
    }
    const input: unknown = JSON.parse(json + decoder.decode());
    if (!input || typeof input !== "object" || !("sample" in input) || !isSampleName(input.sample)) throw invalid;
    return { input, sample: input.sample };
  } catch (error) {
    if (error instanceof GuestError) throw error;
    throw invalid;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  try {
    const { input, sample } = await readSample(request);
    const issue = await samplePrintEdition(sample, input);
    const pdf = await renderToBuffer(EditionDocument({ issue }));
    return new Response(new Uint8Array(pdf), { headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline; filename=Guestpaper.pdf; filename*=UTF-8''" + encodeURIComponent(editionFilename(issue.masthead)),
    } });
  } catch (error) {
    return guestFailure(error);
  }
}
