"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { suggestedTitle } from "../studio/wedding";
import { demoHref } from "../site-chrome";
import { couple } from "./sample";

// Carries the visitor's names into the rehearsal so they never type them twice. With both names,
// /studio/new starts the rehearsal straight away.
export function rehearsalHref(one: string, two: string) {
  const params = new URLSearchParams();
  if (one.trim()) params.set("one", one.trim());
  if (two.trim()) params.set("two", two.trim());
  const query = params.toString();
  return query ? demoHref + "?" + query : demoHref;
}

export function Hero({ onStart, onExamples }: { onStart: () => void; onExamples: () => void }) {
  const [one, setOne] = useState("");
  const [two, setTwo] = useState("");
  const router = useRouter();
  const ids = { one: useId(), two: useId(), names: useId() };
  const href = rehearsalHref(one, two);
  const typed = href !== demoHref;

  function submit(event: FormEvent) {
    event.preventDefault();
    onStart();
    router.push(href);
  }

  return (
    <section className="spread">
      <div className="pitch">
        <h1>
          Your wedding, <br />
          in your guests’ <br />
          own words.
        </h1>
        <p>
          Guests scan a QR code on their table to share photos and notes on the big screen. After the party, we turn
          them into a wedding newspaper you can edit and print.
        </p>
        <form className="hero-names" onSubmit={submit} aria-labelledby={ids.names}>
          <span className="hero-names-label" id={ids.names}>Whose wedding? Type your names to see your newspaper.</span>
          <div className="hero-names-row">
            <label htmlFor={ids.one} className="sr-only">First partner</label>
            <input id={ids.one} maxLength={36} placeholder={couple.one} value={one} autoComplete="off"
              onChange={(e) => setOne(e.target.value)} />
            <span aria-hidden="true">&amp;</span>
            <label htmlFor={ids.two} className="sr-only">Second partner</label>
            <input id={ids.two} maxLength={36} placeholder={couple.two} value={two} autoComplete="off"
              onChange={(e) => setTwo(e.target.value)} />
          </div>
          <div className="try-row">
            <Link className="btn" href={href} onClick={onStart}>
              {typed ? <>Start our rehearsal <span aria-hidden="true">→</span></> : "Start a free rehearsal"}
            </Link>
            <Link className="btn secondary" href="/examples" onClick={onExamples}>
              See examples
            </Link>
          </div>
        </form>
        <small>A rehearsal is a free 24-hour practice run of your wedding. No account, about 5 minutes.</small>
      </div>
      <HeroNewspaper one={one.trim() || couple.one} two={two.trim() || couple.two} />
    </section>
  );
}

const byline = (by: string, table: number) => (
  <span className="byline">
    by {by}, Table {table}
  </span>
);

function HeroNewspaper({ one, two }: { one: string; two: string }) {
  const paper = useRef<HTMLElement>(null);
  const names = one + " & " + two;
  const masthead = suggestedTitle({ partner_one: one, partner_two: two });

  // A slight 3D tilt that follows a mouse. Touch screens and reduced motion keep the paper still.
  useEffect(() => {
    const node = paper.current;
    const area = node?.closest(".spread") as HTMLElement | null;
    if (!node || !area) return;
    if (!matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = node.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / box.width));
        const y = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / box.height));
        node.style.setProperty("--tilt-x", (-y * 5).toFixed(2) + "deg");
        node.style.setProperty("--tilt-y", (x * 6).toFixed(2) + "deg");
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      node.style.removeProperty("--tilt-x");
      node.style.removeProperty("--tilt-y");
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <figure ref={paper} className="press-copy" aria-label={`A sample wedding newspaper for ${one} and ${two}`}>
      <span className="issue-line">
        <span>Vol. 1 &nbsp; No. 1</span>
        <b>Wedding day</b>
        <span>Hudson Valley, New York</span>
      </span>
      <span className="issue-name" style={{ "--fit": Math.min(1, 17 / masthead.length) } as React.CSSProperties}>
        {masthead}
      </span>
      <span className="issue-line">
        <span>Saturday, 12 June 2027</span>
        <span className="issue-names">{names}</span>
      </span>
      <Image src="/weddings/sample/exit-confetti.webp" alt={`${one} and ${two} walking hand in hand through a shower of confetti`}
        width={1152} height={864} sizes="(max-width: 850px) 90vw, 45vw" preload fetchPriority="high" />
      <span className="headline lead" tabIndex={0}>
        <strong>{names} tie the knot</strong>
        {byline("Lucy", 4)}
      </span>
      <span className="cover-text">
        Confetti filled the air as the newlyweds came back down the aisle. {two} grinned, {one} laughed, and the whole
        lawn cheered.
      </span>
      <span className="below-fold">
        <span className="headline" tabIndex={0}>Grandpa Joe hits the dance floor{byline("Ben", 2)}</span>
        <span className="headline" tabIndex={0}>Table six votes on who cries first{byline("Hannah", 6)}</span>
        <span className="headline" tabIndex={0}>The cake survives (barely){byline("Sophie", 1)}</span>
      </span>
    </figure>
  );
}
