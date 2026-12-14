"use client";

import { useState } from "react";
import Link from "next/link";
import { track, useAnalyticsView } from "./analytics/browser";
import { editionPrice } from "./checkout/offer";
import { editions, imagePath } from "./editions";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { Playground, type Mode } from "./playground";
import { sampleNames } from "./guest/shared";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;

export default function Home() {
  useAnalyticsView("home_viewed", visitor, "home");
  const [mode, open] = useState<Mode>();
  return (
    <div className="shell site-shell">
      <SiteHeader onAction={(cta) => track("home_cta_clicked", { ...visitor, cta, placement: "nav" })} />
      <main className="front">
        <section className="spread">
          <div className="pitch">
            <h1>
              Your wedding, <br />
              in your guests' <br />
              own words.
            </h1>
            <p>
              Guests scan a table QR code to share photos and headlines on the big screen. After the party, turn
              their photos, notes and game answers into a wedding newspaper.
            </p>
            <div className="try-row">
              <button className="btn red" onClick={() => open("Newspaper")}>
                Build a newspaper
              </button>
              <button className="btn outline-btn" onClick={() => open("Projector")}>
                Try the projector
              </button>
            </div>
            <small>Use our photos or try your own. No sign-up needed.</small>
          </div>
          <button className="press-copy" onClick={() => open("Newspaper")} aria-label="Edit the sample newspaper">
            <span className="issue-line">
              <span>Vol. 1 &nbsp; No. 1</span>
              <b>Wedding edition</b>
              <span>Lahore, Pakistan</span>
            </span>
            <span className="issue-name">The Wedding Times</span>
            <span className="issue-line">
              <span>Saturday, 12 December 2026</span>
              <span>Meher &amp; Ali</span>
            </span>
            <img
              src="/weddings/lahore.webp"
              alt="Meher and Ali laughing under a shower of petals"
              fetchPriority="high"
            />
            <strong>Meher &amp; Ali tie the knot</strong>
            <span className="cover-text">
              A shower of petals greeted the newlyweds as they stepped into the courtyard. Ali grinned, Meher
              laughed, and the band started up.
            </span>
            <span className="below-fold">
              <span>Grandma steals the dance floor</span>
              <span>Table six votes on who will cook</span>
              <span>A second helping of dessert</span>
            </span>
          </button>
          <button className="mini-show" onClick={() => open("Projector")}>
            <img src="/weddings/dance.webp" alt="Guests dancing" />
            <span>
              <small>
                <i /> Live at the reception
              </small>
              <strong>Grandma steals the dance floor</strong>
              <em>Photo by Zara</em>
            </span>
          </button>
        </section>
        <section className="explain" id="how">
          <div>
            <h2>At the reception</h2>
            <p>
              Print a QR card for each table. Guests can add a photo, leave a note or play a game in their phone
              browser. Let photos appear right away or ask a friend to review them first.
            </p>
            <button className="link" onClick={() => open("Guest")}>
              Try it as a guest
            </button>{" "}
            <Link className="link" href="/demo">
              Try a QR code
            </Link>
          </div>
          <div>
            <h2>After the wedding</h2>
            <p>
              Download the full album, including photos you kept off the screen. Use AI to draft stories from guest
              captions, then edit every page before you print.
            </p>
            <button className="link" onClick={() => open("Newspaper")}>
              Edit a sample issue
            </button>
          </div>
        </section>
        <section id="samples">
          <h2>Inside three wedding newspapers</h2>
          <div className="dispatches">
            {editions.map(({ city, stories: [story] }, i) => (
              <Link key={city} href={"/examples/" + sampleNames[i]}>
                <img src={imagePath(story.photo)} alt={story.headline} />
                <small>{city}</small>
                <strong>{story.headline}</strong>
              </Link>
            ))}
          </div>
        </section>
        <section className="rate">
          <div>
            <h2>One wedding, {editionPrice}</h2>
            <p>
              Try a free rehearsal with five photos and three notes. No account needed. The full edition includes 200 photos and notes, the live
              projector and a printable PDF.
            </p>
          </div>
          <div>
            <Link className="btn red" href="/studio/new">
              Start a rehearsal
            </Link>
            <Link className="link" href="/pricing">
              See pricing
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
      <Playground mode={mode} change={open} />
    </div>
  );
}
