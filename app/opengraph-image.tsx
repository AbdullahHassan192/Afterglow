import { ImageResponse } from "next/og";

export const alt = "Guestpaper: guests’ photos on the big screen, then in your own wedding newspaper";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96, background: "#faf8f1", color: "#1e1c18", fontFamily: "Georgia, serif" }}>
        <div style={{ fontSize: 40, letterSpacing: 6, textTransform: "uppercase", opacity: 0.6 }}>Guestpaper</div>
        <div style={{ fontSize: 88, lineHeight: 1.02, marginTop: 28, letterSpacing: -3 }}>Guests’ photos on the big screen, then in your own wedding newspaper.</div>
        <div style={{ fontSize: 34, marginTop: 40, opacity: 0.7 }}>Rehearse free. Go live for $39, once.</div>
      </div>
    ),
    size,
  );
}
