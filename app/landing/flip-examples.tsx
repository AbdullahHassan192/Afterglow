"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { editions, imagePath, type Edition, type Story } from "../editions";
import { sampleNames, samplePublication, type SampleName } from "../guest/shared";

type Turn = { from: number; to: number; dir: "next" | "prev" };
const pageCount = 3;

// Example newspapers open in place as a small book you can flip through. "Read online" still opens the full page.
export function FlipExamples({
  onOpen,
  heading = true,
}: {
  onOpen: (sample: SampleName, placement: "examples") => void;
  // The examples page has its own title, so it leaves this one out.
  heading?: boolean;
}) {
  const [open, setOpen] = useState<number>();
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  function close() {
    const index = open;
    setOpen(undefined);
    if (index !== undefined) requestAnimationFrame(() => cards.current[index]?.focus());
  }

  return (
    <section id="examples" className="examples" aria-labelledby="examples-title">
      <div className={"examples-head reveal" + (heading ? "" : " sr-only")}>
        <h2 id="examples-title">Inside three wedding newspapers</h2>
        <p>Open one and turn the pages. Every story started as a guest’s photo or note.</p>
      </div>
      {open === undefined ? (
        <div className="dispatches reveal">
          {editions.map(({ city, couple, stories: [story] }, i) => (
            <article key={city} className="dispatch">
              <button type="button" className="dispatch-open" ref={(node) => { cards.current[i] = node; }}
                aria-label={`Flip through ${couple}’s newspaper from ${city}`}
                onClick={() => { setOpen(i); onOpen(sampleNames[i], "examples"); }}>
                <span className="dispatch-cover">
                  <Image src={imagePath(story.photo)} alt="" width={621} height={621}
                    sizes="(max-width: 590px) 92vw, 30vw" style={{ objectPosition: `50% ${story.y}%` }} />
                </span>
                <small>{city}</small>
                <strong>{story.headline}</strong>
                <span className="dispatch-hint" aria-hidden="true">Flip through <span>→</span></span>
              </button>
              <Link className="link" href={"/examples/" + sampleNames[i]}>Read online</Link>
            </article>
          ))}
        </div>
      ) : (
        <FlipBook edition={editions[open]} sample={sampleNames[open]} onClose={close} />
      )}
    </section>
  );
}

function FlipBook({ edition, sample, onClose }: { edition: Edition; sample: SampleName; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<Turn>();
  const region = useRef<HTMLDivElement>(null);
  const swipe = useRef<number>(undefined);

  useEffect(() => region.current?.focus(), []);

  // A turn that never animates (reduced motion, a hidden tab) still has to finish.
  useEffect(() => {
    if (!turn) return;
    const timer = setTimeout(() => finish(turn), 900);
    return () => clearTimeout(timer);
  }, [turn]);

  function finish(done: Turn) {
    setTurn((current) => (current === done ? undefined : current));
    setPage(done.to);
  }

  function go(to: number) {
    if (to < 0 || to >= pageCount || turn) return;
    const shown = page;
    if (to === shown) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setPage(to);
    const next: Turn = { from: shown, to, dir: to > shown ? "next" : "prev" };
    setTurn(next);
    if (next.dir === "next") setPage(to);
  }

  function key(event: KeyboardEvent) {
    if (event.key === "ArrowRight") go((turn?.to ?? page) + 1);
    else if (event.key === "ArrowLeft") go((turn?.to ?? page) - 1);
    else if (event.key === "Escape") onClose();
    else return;
    event.preventDefault();
  }

  const end = (event: PointerEvent) => {
    if (swipe.current === undefined) return;
    const dx = event.clientX - swipe.current;
    swipe.current = undefined;
    if (Math.abs(dx) > 40) go(page + (dx < 0 ? 1 : -1));
  };

  const current = turn?.to ?? page;
  // Turning forward, the old page lifts off the new one. Turning back, the earlier page falls back over it.
  const base = turn?.dir === "prev" ? turn.from : page;
  const overlay = turn && (turn.dir === "next" ? turn.from : turn.to);

  return (
    <div className="flipbook" ref={region} tabIndex={-1} role="region" onKeyDown={key}
      aria-label={`${edition.couple}’s example newspaper`}>
      <div className="flip-stage" onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={end}
        onPointerCancel={() => { swipe.current = undefined; }}>
        <div className="flip-sheet">
          <ExamplePage edition={edition} index={base} />
        </div>
        {turn && overlay !== undefined && (
          <div className={"flip-sheet turning turn-" + turn.dir} key={turn.from + "-" + turn.to} aria-hidden="true"
            onAnimationEnd={() => finish(turn)}>
            <ExamplePage edition={edition} index={overlay} />
          </div>
        )}
      </div>
      <div className="flip-controls">
        <button type="button" className="btn secondary" onClick={() => go(current - 1)} disabled={current === 0}>
          <span aria-hidden="true">←</span> Previous page
        </button>
        <span className="flip-count" aria-live="polite">Page {current + 1} of {pageCount}</span>
        <button type="button" className="btn secondary" onClick={() => go(current + 1)} disabled={current === pageCount - 1}>
          Next page <span aria-hidden="true">→</span>
        </button>
      </div>
      <div className="flip-links">
        <Link className="link" href={"/examples/" + sample}>Read online</Link>
        <button type="button" className="link" onClick={onClose}>Back to all three</button>
      </div>
    </div>
  );
}

function Story({ story, size, lead = false }: { story: Story; size: string; lead?: boolean }) {
  return (
    <article className={"ex-story" + (lead ? " lead" : "")}>
      <Image src={imagePath(story.photo)} alt={story.headline} width={621} height={621} sizes={size}
        style={{ objectPosition: `50% ${story.y}%` }} />
      <h3>{story.headline}</h3>
      <p>{story.caption}</p>
      <small>By {story.by}</small>
    </article>
  );
}

function ExamplePage({ edition, index }: { edition: Edition; index: number }) {
  const [lead, feature, ...inside] = edition.stories;
  return (
    <div className="ex-page">
      {index === 0 ? (
        <>
          <header className="ex-mast">
            <span className="ex-topline"><span>{edition.couple}</span><b>Example</b></span>
            <span className="ex-title">{samplePublication(edition.city)}</span>
            <span className="ex-topline"><span>{edition.city}</span><span>{edition.date}</span></span>
          </header>
          <Story story={lead} size="(max-width: 600px) 86vw, 460px" lead />
        </>
      ) : (
        <>
          <span className="ex-running"><span>{samplePublication(edition.city)}</span><span>Page {index + 1}</span></span>
          {index === 1 ? (
            <Story story={feature} size="(max-width: 600px) 86vw, 460px" lead />
          ) : (
            <div className="ex-inside">
              {inside.map((story) => <Story key={story.photo} story={story} size="(max-width: 600px) 42vw, 230px" />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
