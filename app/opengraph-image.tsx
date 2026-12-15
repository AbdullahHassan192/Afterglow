import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Afterglow: your wedding, as everyone saw it. Guests’ photos on the big screen, then in your own wedding newspaper.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const asset = (file: string) => readFile(join(process.cwd(), "assets", file));
  const [mark, mast, serif, serifMedium] = await Promise.all([
    readFile(join(process.cwd(), "public/mark.svg"), "base64"),
    asset("grenze-gotisch-latin-600-normal.woff"),
    asset("newsreader-latin-400-normal.woff"),
    asset("newsreader-latin-500-normal.woff"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96, background: "#faf8f1", color: "#1e1c18", fontFamily: "Newsreader" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <img src={`data:image/svg+xml;base64,${mark}`} width={76} height={76} alt="" />
          <div style={{ fontFamily: "Grenze Gotisch", fontWeight: 600, fontSize: 64, lineHeight: 1 }}>Afterglow</div>
        </div>
        <div style={{ fontSize: 88, fontWeight: 500, lineHeight: 1.02, marginTop: 36, letterSpacing: -3 }}>Your wedding, as everyone saw it.</div>
        <div style={{ fontSize: 36, lineHeight: 1.25, marginTop: 30, opacity: 0.8 }}>Guests’ photos on the big screen, then in your own wedding newspaper.</div>
        <div style={{ fontSize: 30, marginTop: 24, opacity: 0.6 }}>Rehearse free. Go live for $39, once.</div>
      </div>
    ),
    { ...size, fonts: [
      { name: "Grenze Gotisch", data: mast, weight: 600, style: "normal" },
      { name: "Newsreader", data: serif, weight: 400, style: "normal" },
      { name: "Newsreader", data: serifMedium, weight: 500, style: "normal" },
    ] },
  );
}
