"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { screenLayouts, type ScreenLayout } from "../guest/shared";
import "../wall.css";
import { QrMark } from "./journey";
import { photos, type SamplePhoto } from "./sample";

const layouts = Object.keys(screenLayouts) as ScreenLayout[];
const blurbs: Record<ScreenLayout, string> = {
  single: "One photo at a time, with its caption beside it.",
  broadsheet: "Several photos & notes at once, laid out like a front page.",
  cinema: "One photo, edge to edge, with the headline over it.",
  album: "One photo on paper, framed like an album page.",
  gallery: "A grid of the latest photos for a busy room.",
};
const interval = 3600;

// Lightweight versions of the real projector layouts. They use the venue screen's own styles (wall.css),
// with Next images so the homepage stays fast.
export function ProjectorDemo() {
  const [layout, setLayout] = useState<ScreenLayout>("single");
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    const node = frame.current;
    if (!node || !("IntersectionObserver" in window)) return setVisible(true);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = setInterval(() => setLayout((current) => layouts[(layouts.indexOf(current) + 1) % layouts.length]), interval);
    return () => clearInterval(timer);
  }, [playing, visible]);

  return (
    <section className="play-projector" aria-labelledby="projector-title">
      <div className="play-copy reveal">
        <small>During the reception</small>
        <h2 id="projector-title">A projector you can play with</h2>
        <p>Pick how approved photos & notes appear on the big screen. You can switch layouts during the party.</p>
        <div className="layout-chips" role="group" aria-label="Projector layout">
          {layouts.map((key) => (
            <button key={key} type="button" className="layout-chip" aria-pressed={layout === key}
              onClick={() => { setLayout(key); setPlaying(false); }}>
              {screenLayouts[key]}
            </button>
          ))}
        </div>
        <p className="layout-blurb" aria-live="polite">{blurbs[layout]}</p>
        <button type="button" className="link autoplay-toggle" onClick={() => setPlaying(!playing)}>
          {playing ? "Pause the slideshow" : "Play the slideshow"}
        </button>
      </div>
      <div className="mini-venue reveal" ref={frame}>
        <div className={"mini-screen venue-" + layout}>
          <span className="mini-mast">The Emma &amp; James Times</span>
          <div className="mini-body">
            <div className="mini-stack">
              {layouts.map((key) => (
                <div key={key} className="mini-layer" data-active={layout === key || undefined} aria-hidden={layout !== key}>
                  <Layout layout={key} />
                </div>
              ))}
            </div>
            <span className="mini-rail" aria-hidden="true"><QrMark /><small>Scan to share</small></span>
          </div>
        </div>
        <span className="mini-stand" aria-hidden="true" />
      </div>
    </section>
  );
}

function Photo({ photo, sizes, style }: { photo: SamplePhoto; sizes: string; style?: React.CSSProperties }) {
  return (
    <Image src={photo.src} alt="" width={photo.width} height={photo.height} sizes={sizes}
      style={{ objectPosition: `50% ${photo.y ?? 50}%`, ...style }} />
  );
}

function Caption({ photo, caption, byline = true }: { photo: SamplePhoto; caption?: string; byline?: boolean }) {
  return (
    <figcaption>
      <strong>{photo.headline}</strong>
      {caption && <p>{caption}</p>}
      {byline && <small>{photo.by}</small>}
    </figcaption>
  );
}

function Layout({ layout }: { layout: ScreenLayout }) {
  if (layout === "single")
    return (
      <div className="projection frame-single" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <figure>
          <Photo photo={photos.grandpa} sizes="(max-width: 850px) 60vw, 420px" />
          <Caption photo={photos.grandpa} caption="He promised one song. He stayed for six and taught the bride his best move." />
        </figure>
      </div>
    );
  if (layout === "cinema")
    return (
      <div className="projection frame-cinema" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <figure>
          <Photo photo={photos.sparklers} sizes="(max-width: 850px) 90vw, 680px" />
          <Caption photo={photos.sparklers} />
        </figure>
      </div>
    );
  if (layout === "album")
    return (
      <div className="projection frame-album" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <figure>
          <Photo photo={photos.cake} sizes="(max-width: 850px) 50vw, 360px" style={{ objectFit: "contain" }} />
          <Caption photo={photos.cake} />
        </figure>
      </div>
    );
  if (layout === "gallery") {
    const grid = [photos.confetti, photos.grandpa, photos.speech, photos.selfie, photos.fries, photos.sparklers];
    return (
      <div className="projection frame-gallery many" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))", gridAutoRows: "minmax(0,1fr)" }}>
        {grid.map((photo) => (
          <figure key={photo.src}>
            <Photo photo={photo} sizes="(max-width: 850px) 30vw, 230px" />
            <Caption photo={photo} byline={false} />
          </figure>
        ))}
      </div>
    );
  }
  // The broadsheet sizes each row to the photos' own shapes, like the real one, so nothing is cropped.
  const rows = [
    { height: 37, items: [photos.confetti, photos.cake, photos.speech] },
    { height: 27, items: [photos.selfie, null, photos.fries, photos.carol] },
  ];
  return (
    <div className="projection bs mini-bs">
      {rows.map((row, r) => (
        <div className="bs-row" key={r}>
          {row.items.map((photo, i) => {
            const ratio = photo ? photo.width / photo.height : 1.25;
            const width = `${(row.height * ratio).toFixed(2)}cqh`;
            return (
              <figure key={photo?.src ?? "note"} style={{ width }}>
                {photo ? (
                  <>
                    <Photo photo={photo} sizes="(max-width: 850px) 25vw, 200px" style={{ height: row.height + "cqh" }} />
                    <figcaption>
                      <strong>{photo.headline}</strong>
                      <small>{photo.by}</small>
                    </figcaption>
                  </>
                ) : (
                  <blockquote className="bs-note" style={{ height: `calc(${row.height}cqh + var(--bs-font) * 3.1)` }} key={i}>
                    <p>Wishing you a lifetime of Sunday pancakes.</p>
                    <small>Aunt Carol</small>
                  </blockquote>
                )}
              </figure>
            );
          })}
        </div>
      ))}
    </div>
  );
}
