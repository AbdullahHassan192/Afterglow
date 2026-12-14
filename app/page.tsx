"use client";

import Image from "next/image";
import Link from "next/link";
import { track, useAnalyticsView } from "./analytics/browser";
import { editionPrice } from "./checkout/offer";
import { editions, imagePath } from "./editions";
import { sampleNames } from "./guest/shared";
import { demoHref, SiteFooter, SiteHeader } from "./site-chrome";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;
type Placement = "nav" | "hero" | "pricing";
const cta = (name: "try_demo" | "examples" | "price" | "sign_in", placement: Placement) => () =>
  track("home_cta_clicked", { ...visitor, cta: name, placement });

export default function Home() {
  useAnalyticsView("home_viewed", visitor, "home");
  return (
    <div className="shell site-shell">
      <SiteHeader onAction={(action) => cta(action, "nav")()} />
      <main className="front">
        <section className="spread">
          <div className="pitch">
            <h1>
              Your wedding, <br />
              in your guests' <br />
              own words.
            </h1>
            <p>
              Guests scan a QR code on their table to share photos and notes on the big screen. After the party, we
              turn them into a wedding newspaper you can edit and print.
            </p>
            <div className="try-row">
              <Link className="btn" href={demoHref} onClick={cta("try_demo", "hero")}>
                Try the demo
              </Link>
              <a className="btn secondary" href="#examples" onClick={cta("examples", "hero")}>
                See examples
              </a>
            </div>
            <small>Free · no account · takes 5 minutes</small>
          </div>
          <HeroNewspaper />
        </section>

        <section className="how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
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

        <section id="examples" aria-labelledby="examples-title">
          <h2 id="examples-title">Inside three wedding newspapers</h2>
          <div className="dispatches">
            {editions.map(({ city, stories: [story] }, i) => (
              <Link key={city} href={"/examples/" + sampleNames[i]}
                onClick={() => track("sample_issue_opened", { ...visitor, sample_id: sampleNames[i], placement: "examples" })}>
                <Image src={imagePath(story.photo)} alt={story.headline} width={621} height={621}
                  sizes="(max-width: 590px) 92vw, 30vw" style={{ objectPosition: `50% ${story.y}%` }} />
                <small>{city}</small>
                <strong>{story.headline}</strong>
              </Link>
            ))}
          </div>
        </section>

        <section className="rate">
          <div>
            <h2>Rehearse free. Go live for {editionPrice} per wedding.</h2>
            <p>
              Try every part of Guestpaper with your own names first. When you're ready, going live opens it up to
              200 photos and notes from your guests.
            </p>
          </div>
          <div>
            <Link className="btn" href={demoHref} onClick={cta("try_demo", "pricing")}>
              Try the demo
            </Link>
            <Link className="link" href="/pricing" onClick={cta("price", "pricing")}>
              See pricing
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function HeroNewspaper() {
  return (
    <figure className="press-copy" aria-label="A sample wedding newspaper for Emma and James">
      <span className="issue-line">
        <span>Vol. 1 &nbsp; No. 1</span>
        <b>Wedding edition</b>
        <span>Hudson Valley, New York</span>
      </span>
      <span className="issue-name">The Wedding Times</span>
      <span className="issue-line">
        <span>Saturday, 12 June 2027</span>
        <span>Emma &amp; James</span>
      </span>
      <Image src="/weddings/sample/exit-confetti.webp" alt="Emma and James walking hand in hand through a shower of confetti"
        width={1152} height={864} sizes="(max-width: 850px) 90vw, 45vw" preload fetchPriority="high" />
      <strong>Emma &amp; James tie the knot</strong>
      <span className="cover-text">
        Confetti filled the air as the newlyweds came back down the aisle. James grinned, Emma laughed, and the whole
        lawn cheered.
      </span>
      <span className="below-fold">
        <span>Grandpa Joe hits the dance floor</span>
        <span>Table six votes on who cries first</span>
        <span>The cake survives (barely)</span>
      </span>
    </figure>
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

function TableCardVisual() {
  return (
    <div className="how-visual" aria-hidden="true">
      <div className="mock-card">
        <span className="mock-card-names">Emma &amp; James</span>
        <svg viewBox={`-1 -1 ${qrSize + 2} ${qrSize + 2}`} shapeRendering="crispEdges">
          <rect x="-1" y="-1" width={qrSize + 2} height={qrSize + 2} fill="#fffef8" />
          {qrCells.map((on, i) => on && <rect key={i} x={i % qrSize} y={Math.floor(i / qrSize)} width="1" height="1" />)}
        </svg>
        <span className="mock-card-call">Scan to share a photo</span>
        <span className="mock-card-table">Table 6</span>
      </div>
    </div>
  );
}

function ReceptionVisual() {
  return (
    <div className="how-visual reception-visual" aria-hidden="true">
      <div className="mock-phone">
        <Image src="/weddings/loft-toast.webp" alt="" width={120} height={120} sizes="120px" />
        <span className="mock-caption">The loudest toast of the night</span>
        <span className="mock-send">Send photo</span>
      </div>
      <span className="mock-flight" />
      <div className="mock-screen">
        <Image className="screen-before" src="/weddings/friends.webp" alt="" width={260} height={260} sizes="260px" />
        <Image className="screen-after" src="/weddings/loft-toast.webp" alt="" width={260} height={260} sizes="260px" />
        <span className="mock-screen-caption">
          <span className="screen-before">One last song turns into five</span>
          <span className="screen-after">The loudest toast of the night</span>
        </span>
      </div>
    </div>
  );
}

function NewspaperVisual() {
  return (
    <div className="how-visual" aria-hidden="true">
      <div className="mock-paper">
        <span className="mock-paper-mast">The Wedding Times</span>
        <span className="mock-paper-rule" />
        <Image src="/weddings/loft-cake.webp" alt="" width={260} height={260} sizes="260px" />
        <span className="mock-paper-head">The cake survives (barely)</span>
        <span className="mock-paper-columns"><i /><i /><i /></span>
      </div>
    </div>
  );
}
