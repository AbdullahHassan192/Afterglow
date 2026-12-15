"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { photos } from "./sample";

const steps = [
  { label: "The phone", title: "Ben scans the table card and sends a photo.", text: "No app and no account. The phone camera opens the guest page." },
  { label: "Your review", title: "It waits for you to approve it.", text: "You, or a friend you trust, choose what reaches the room." },
  { label: "The projector", title: "The whole room sees it.", text: "Approved photos & notes rotate on the projector all night." },
  { label: "The newspaper", title: "It lands in your newspaper.", text: "After the party, we lay out the pages. You edit, then print." },
] as const;

const star = photos.grandpa;
// The middle of each step, as a fraction of the story's scroll.
const stepCentres = [0.125, 0.375, 0.625, 0.875];

// One photo travels from a guest's phone to the printed page as the visitor scrolls. Browsers with scroll-driven
// animations follow the scroll exactly; others step through with an IntersectionObserver. Reduced motion, and
// browsers with neither, see the three static cards instead.
export function PhotoJourney() {
  const story = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"io">();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (CSS.supports("animation-timeline: view()") || !("IntersectionObserver" in window)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setMode("io");
    const markers = story.current?.querySelectorAll<HTMLElement>("[data-step]");
    if (!markers) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setStep(Number((entry.target as HTMLElement).dataset.step));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    markers.forEach((marker) => observer.observe(marker));
    return () => observer.disconnect();
  }, []);

  // How far through the story the visitor has scrolled, from 0 to 1. The step bars fill with it and the
  // scene drifts a little, so scrolling always visibly does something, even between steps.
  useEffect(() => {
    const el = story.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const travel = Math.max(1, el.offsetHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -el.getBoundingClientRect().top / travel));
      el.style.setProperty("--journey-progress", progress.toFixed(4));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Scroll to the middle of a step's hold, where both the scroll-driven animation and the observer show it.
  function goTo(i: number) {
    const el = story.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: top + travel * stepCentres[i], behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section className="journey" id="how" aria-labelledby="how-title" data-mode={mode}>
      <header className="journey-head reveal">
        <small>How it works</small>
        <h2 id="how-title">One photo’s journey</h2>
        <p>Follow one guest’s photo from the table card to the printed page.</p>
      </header>

      <div className="journey-story" ref={story} style={{ "--step": step } as React.CSSProperties}>
        {steps.map((_, i) => <span key={i} className="journey-marker" data-step={i} aria-hidden="true" />)}
        <div className="journey-sticky">
          <ol className="journey-captions">
            {steps.map((s, i) => (
              <li key={s.label} data-active={mode && step === i ? "" : undefined}>
                <small>Step {i + 1}: {s.label}</small>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="journey-stage" aria-hidden="true">
            <div className="journey-track" data-step={mode ? step : undefined}>
              {[PhoneScene, QueueScene, ProjectorScene, PaperScene].map((Scene, i) => (
                <div key={i} className="scene-slot" style={{ "--i": i } as React.CSSProperties}><Scene /></div>
              ))}
            </div>
          </div>
          <ol className="journey-progress" aria-label="Steps">
            {steps.map((s, i) => (
              <li key={s.label} data-active={mode && step === i ? "" : undefined} style={{ "--i": i } as React.CSSProperties}>
                <button type="button" onClick={() => goTo(i)} aria-current={mode && step === i ? "step" : undefined}>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <ol className="how-steps">
        <li>
          <TableCardVisual />
          <small>Before</small>
          <h3>Print a card for each table.</h3>
          <p>Each card has a QR code. Guests scan it with their phone camera, with no app to download.</p>
        </li>
        <li>
          <ReceptionVisual />
          <small>During</small>
          <h3>Guests share photos, notes and votes.</h3>
          <p>You approve what goes on screen, and the projector shows it to the room.</p>
        </li>
        <li>
          <NewspaperVisual />
          <small>After</small>
          <h3>Your newspaper, ready to print.</h3>
          <p>We lay out the newspaper from your guests' photos. You edit every page, then print.</p>
        </li>
      </ol>
    </section>
  );
}

function StarPhoto({ className, sizes }: { className?: string; sizes: string }) {
  return (
    <Image className={className} src={star.src} alt="" width={star.width} height={star.height} sizes={sizes}
      style={{ objectPosition: `50% ${star.y}%` }} />
  );
}

function PhoneScene() {
  return (
    <div className="scene scene-phone">
      <div className="mock-card scene-card">
        <span className="mock-card-names">Emma &amp; James</span>
        <QrMark />
        <span className="mock-card-call">Scan to share a photo</span>
        <span className="mock-card-table">Table 4</span>
      </div>
      <div className="scene-device">
        <span className="device-mast">Emma &amp; James</span>
        <StarPhoto className="s-photo" sizes="(max-width: 700px) 40vw, 220px" />
        <span className="device-field">{star.headline}</span>
        <span className="device-field faint">Ben, table 4</span>
        <span className="device-send">Send photo</span>
      </div>
    </div>
  );
}

function QueueScene() {
  const others = [photos.carol, photos.fries];
  return (
    <div className="scene scene-queue">
      <div className="queue-panel">
        <span className="queue-title">Waiting for review <b>3</b></span>
        <div className="queue-row is-new">
          <StarPhoto className="s-photo" sizes="(max-width: 700px) 18vw, 110px" />
          <span><strong>{star.headline}</strong><small>Ben, just now</small></span>
          <span className="queue-actions"><i className="approve">Approve</i><i>Decline</i></span>
        </div>
        {others.map((p) => (
          <div className="queue-row" key={p.src}>
            <Image src={p.src} alt="" width={p.width} height={p.height} sizes="(max-width: 700px) 18vw, 110px"
              style={{ objectPosition: `50% ${p.y}%` }} />
            <span><strong>{p.headline}</strong><small>{p.by}</small></span>
            <span className="queue-actions"><i>Approve</i><i>Decline</i></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectorScene() {
  return (
    <div className="scene scene-projector">
      <div className="scene-screen">
        <span className="screen-mast">The Emma &amp; James Times</span>
        <div className="screen-body">
          <figure>
            <StarPhoto className="s-photo" sizes="(max-width: 700px) 80vw, 560px" />
            <figcaption>
              <strong>{star.headline}</strong>
              <small>{star.by}</small>
            </figcaption>
          </figure>
          <span className="screen-rail"><QrMark /><small>Scan to share</small></span>
        </div>
      </div>
      <span className="screen-stand" />
    </div>
  );
}

function PaperScene() {
  return (
    <div className="scene scene-paper">
      <div className="mock-paper scene-page">
        <span className="mock-paper-mast">The Emma &amp; James Times</span>
        <span className="mock-paper-rule" />
        <StarPhoto className="s-photo" sizes="(max-width: 700px) 50vw, 300px" />
        <span className="mock-paper-head">{star.headline}</span>
        <span className="scene-byline">By {star.by}</span>
        <span className="mock-paper-columns"><i /><i /><i /></span>
      </div>
    </div>
  );
}

// A made-up QR pattern for illustration only, so nobody scans it expecting a real wedding.
const qrSize = 21;
const qrCells = Array.from({ length: qrSize * qrSize }, (_, i) => {
  const x = i % qrSize, y = Math.floor(i / qrSize);
  const finder = (fx: number, fy: number) => {
    const dx = x - fx, dy = y - fy;
    if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return null;
    const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    return ring !== 2;
  };
  const corner = finder(0, 0) ?? finder(14, 0) ?? finder(0, 14);
  if (corner !== null) return corner;
  if (x === 7 || y === 7 || (x === 13 && y < 8) || (y === 13 && x < 8)) return false;
  return ((x * 7 + y * 13 + x * y * 3) % 5) < 2;
});

export function QrMark() {
  return (
    <svg className="qr-mark" viewBox={`-1 -1 ${qrSize + 2} ${qrSize + 2}`} shapeRendering="crispEdges">
      <rect x="-1" y="-1" width={qrSize + 2} height={qrSize + 2} fill="#fffef8" />
      {qrCells.map((on, i) => on && <rect key={i} x={i % qrSize} y={Math.floor(i / qrSize)} width="1" height="1" />)}
    </svg>
  );
}

function TableCardVisual() {
  return (
    <div className="how-visual" aria-hidden="true">
      <div className="mock-card">
        <span className="mock-card-names">Emma &amp; James</span>
        <QrMark />
        <span className="mock-card-call">Scan to share a photo</span>
        <span className="mock-card-table">Table 6</span>
      </div>
    </div>
  );
}

function ReceptionVisual() {
  const before = photos.confetti;
  return (
    <div className="how-visual reception-visual" aria-hidden="true">
      <div className="mock-phone">
        <Image src={star.src} alt="" width={star.width} height={star.height} sizes="120px" />
        <span className="mock-caption">{star.headline}</span>
        <span className="mock-send">Send photo</span>
      </div>
      <span className="mock-flight" />
      <div className="mock-screen">
        <Image className="screen-before" src={before.src} alt="" width={before.width} height={before.height} sizes="260px" />
        <Image className="screen-after" src={star.src} alt="" width={star.width} height={star.height} sizes="260px" />
        <span className="mock-screen-caption">
          <span className="screen-before">{before.headline}</span>
          <span className="screen-after">{star.headline}</span>
        </span>
      </div>
    </div>
  );
}

function NewspaperVisual() {
  const cake = photos.cake;
  return (
    <div className="how-visual" aria-hidden="true">
      <div className="mock-paper">
        <span className="mock-paper-mast">The Emma &amp; James Times</span>
        <span className="mock-paper-rule" />
        <Image src={cake.src} alt="" width={cake.width} height={cake.height} sizes="260px" style={{ objectPosition: `50% ${cake.y}%` }} />
        <span className="mock-paper-head">{cake.headline}</span>
        <span className="mock-paper-columns"><i /><i /><i /></span>
      </div>
    </div>
  );
}
