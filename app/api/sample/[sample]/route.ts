import { renderToBuffer } from "@react-pdf/renderer";
import { samplePrintEdition } from "../../../keepsake/server";
import { EditionDocument } from "../../../keepsake/document";
import { isSampleName, sampleNames } from "../../../guest/shared";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return sampleNames.map((sample) => ({ sample }));
}

export async function GET(_: Request, { params }: { params: Promise<{ sample: string }> }) {
  const { sample } = await params;
  if (!isSampleName(sample)) return new Response(null, { status: 404 });
  const issue = await samplePrintEdition(sample);
  const bytes = await renderToBuffer(EditionDocument({ issue }));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename=Guestpaper-" + sample + ".pdf",
    },
  });
}
