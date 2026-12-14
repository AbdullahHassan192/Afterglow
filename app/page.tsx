"use client";

import Image from "next/image";
import Link from "next/link";
import { track, useAnalyticsView } from "./analytics/browser";
import { editionPrice } from "./checkout/offer";
import DemoLauncher from "./demo/launcher";
import { liveDemoSample, liveDemoWedding } from "./demo/sample";
import { imagePath } from "./editions";
import { SampleWall } from "./home-live-demo";
import { SampleNewspaper } from "./home-newspaper";
import { SampleActions } from "./sample-actions";
import { SiteFooter, SiteHeader } from "./site-chrome";
import "./home.css";
import "./guest/invite.css";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;

export default function Home() {
  useAnalyticsView("home_viewed", visitor, "home");

  return (
    <div className="shell site-shell">
      <SiteHeader onAction={(cta) => track("home_cta_clicked", { ...visitor, cta, placement: "nav" })} />
      <main>
        <section className="live-hero">
          <div className="live-intro">
            <h1><span>A live photo wall.</span>{" "}<span>A newspaper to keep.</span></h1>
            <p className="live-summary">
              Guests scan a QR code to share photos or leave a note. Show your favorite photos at the reception and put them
              in a print-ready wedding newspaper you can customize. Download the full guest photo album too.
            </p>
            <DemoLauncher homepage />
          </div>
          <SampleWall />
        </section>
        <section className="morning" id="samples" aria-labelledby="sample-title" tabIndex={-1}>
          <SampleNewspaper wedding={liveDemoWedding} />
          <div>
            <h2 id="sample-title">Your wedding newspaper, ready to make your own.</h2>
            <p>Choose a cover, collect guest messages and add your own <em>Who’s more likely to…?</em> game. Try it on a sample wedding and download the finished A4 proof.</p>
            <SampleActions sample={liveDemoSample} />
            <h3>The full photo album too</h3>
            <p>Download a ZIP of all the photos still saved for your wedding, including ones that never went on screen or into print.</p>
            <div className="sample-album" aria-label="Sample wedding photos" role="group">
              {liveDemoWedding.stories.map((story) => (
                <Image key={story.photo} src={imagePath(story.photo)} alt={story.headline} width={112} height={76} unoptimized />
              ))}
            </div>
          </div>
        </section>
        <section className="home-offer" id="pricing" aria-labelledby="home-offer-heading">
          <div>
            <h2 id="home-offer-heading">Rehearse free. Go live for {editionPrice}.</h2>
            <p>One payment per wedding for the live guest QR, venue screen, and full newspaper PDF.</p>
          </div>
          <div className="site-actions">
            <Link className="btn live-primary" href="/studio/new" onClick={() => {
              track("home_cta_clicked", { ...visitor, cta: "create_wedding", placement: "pricing" });
            }}>Start a rehearsal</Link>
            <Link className="link" href="/pricing" onClick={() => {
              track("home_cta_clicked", { ...visitor, cta: "price", placement: "pricing" });
            }}>See what’s included</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
