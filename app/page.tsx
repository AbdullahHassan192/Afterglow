"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { track, useAnalyticsAllowed, useAnalyticsView } from "./analytics/browser";
import { editionPrice, weddingEdition } from "./checkout/offer";
import { editions, imagePath } from "./editions";
import "./home.css";
import "./guest/guest.css";
import {
  LiveDemo, SampleWall, liveDemoPaper, liveDemoSample, liveDemoWedding, startLiveDemo,
} from "./home-live-demo";
import { sampleNames, samplePublication } from "./guest/shared";
import "./guest/invite.css";

const DemoInvite = dynamic(() => import("./guest/demo-invite"), {
  loading: () => <p role="status" className="demo-loading">Loading the QR demo…</p>,
});
const GuestEditor = dynamic(() => import("./guest/editor"), {
  loading: () => <p role="status" className="demo-loading">Loading the cover editor…</p>,
});

const questions = [
  [
    "Do guests need an account?",
    "No. They scan a QR code or open your link in a browser. They can save a front page without sending their photo.",
  ],
  [
    "Who can see the photos?",
    "Only the couple and their chosen reviewer see submissions before approval. Approved stories can appear on the venue screen, in the PDF and for anyone who has the newspaper link. Keep links in your wedding group.",
  ],
  [
    "Can a friend review stories?",
    "You can give a friend a private review link to edit and approve stories. You control the layout and can revoke access at any time. A projector is optional.",
  ],
  [
    "What if the Wi-Fi drops?",
    "Guests with the editor open can keep working on their cover. If a send fails, reconnect and retry from the same browser. An open screen keeps its last edition while it reconnects.",
  ],
  [
    "Can we collect stories the next day?",
    "Yes. Keep the guest link open or reopen it later. Each submission counts, even if the same guest sends several stories. Rehearsals allow up to five submissions.",
  ],
  [
    "How long are photos kept?",
    "Sample rooms expire after 24 hours. Saved rehearsals stay in your account until you reset or delete them. To remove a submitted photo, ask the couple to archive and delete the story. Copies already downloaded stay with their recipients.",
  ],
  [
    "Do you send printed copies?",
    "You download an A4 PDF to print at home or take to a print shop. Printing and delivery are separate.",
  ],
];
type Panel =
  | { kind: "live"; attempt: ReturnType<typeof startLiveDemo> }
  | { kind: "qr" }
  | { kind: "cover"; edition: number; story: number };

export default function Home() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const home = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;
  const pricing = useRef<HTMLElement>(null);
  const measurementAllowed = useAnalyticsAllowed();
  useAnalyticsView("home_viewed", home, "home");
  useEffect(() => {
    if (!measurementAllowed || !pricing.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry.isIntersecting) return;
      timer = setTimeout(() => {
        if (document.hidden) return;
        track("edition_offer_viewed", { actor_role: "visitor", surface: "home", mode: "marketing", placement: "pricing",
          offer_code: weddingEdition.code, payment_mode: "test", amount_minor: weddingEdition.amount, currency: weddingEdition.currency }, { once: "pricing" });
      }, 1000);
    }, { threshold: 0.15 });
    observer.observe(pricing.current);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [measurementAllowed]);
  useLayoutEffect(() => {
    if (panel && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      dialog.current.scrollTop = 0;
    }
  }, [panel]);

  function homeAction(cta: "solo_demo" | "qr_demo" | "create_wedding" | "sign_in" | "price", placement: "nav" | "hero" | "examples" | "walkthrough" | "pricing" | "footer" | "demo") {
    track("home_cta_clicked", { ...home, cta, placement });
  }
  function openLiveDemo(placement: "nav" | "hero") {
    homeAction("solo_demo", placement);
    setPanel({ kind: "live", attempt: startLiveDemo() });
  }

  function openQrDemo() {
    homeAction("qr_demo", "hero");
    setPanel({ kind: "qr" });
  }

  function openCover(edition: number, story: number) {
    homeAction("solo_demo", "examples");
    track("sample_issue_opened", { ...home, placement: "examples", sample_id: sampleNames[edition] });
    setPanel({ kind: "cover", edition, story });
  }

  function openSamplePaper(placement: "hero" | "demo") {
    track("sample_pdf_opened", { ...home, placement, sample_id: liveDemoSample });
  }

  const event = panel?.kind === "cover" ? editions[panel.edition] : liveDemoWedding;
  return (
    <main className="shell landing">
      <header className="nav flex items-center justify-between">
        <div className="logo">Guestpaper</div>
        <nav className="flex items-center">
          <button className="desktop-nav" onClick={() => openLiveDemo("nav")}>
            Demo
          </button>
          <a className="desktop-nav" href="#pricing">
            Pricing
          </a>
          <Link href="/studio" onClick={() => homeAction("sign_in", "nav")}>My weddings</Link>
          <Link className="btn" href="/studio/new" onClick={() => homeAction("create_wedding", "nav")}>
            Create a wedding
          </Link>
        </nav>
      </header>
      <section className="live-hero">
        <div className="live-intro">
          <h1>Your guests’ photos on the big screen.</h1>
          <p className="live-summary">
            Guests scan a QR code to share photos. You choose what goes on the venue screen and into the wedding
            newspaper you keep.
          </p>
          <div className="live-actions">
            <button className="btn live-primary" onClick={() => openLiveDemo("hero")}>
              Try the live demo
            </button>
            <a
              className="link"
              href={liveDemoPaper}
              target="_blank"
              rel="noreferrer"
              onClick={() => openSamplePaper("hero")}
            >
              See a sample newspaper
            </a>
          </div>
          <button className="link live-qr" onClick={openQrDemo}>Try on two devices</button>
        </div>
        <SampleWall />
      </section>
      <section className="morning" id="samples">
        <div className="morning-photo">
          <Image
            src={imagePath(liveDemoWedding.stories[1].photo)}
            alt="Grandma and the best man on the dance floor"
            width={560}
            height={320}
            unoptimized
          />
        </div>
        <div>
          <h2>The stories you missed, ready to print.</h2>
          <p>Pick a lead photo, check each page and download your wedding newspaper as an A4 PDF.</p>
          <h3>Read a sample edition</h3>
          <div className="issue-links">
            {editions.map((edition, i) => (
              <a
                key={edition.city}
                className="link"
                target="_blank"
                rel="noreferrer"
                href={"/examples/" + sampleNames[i]}
                onClick={() => track("sample_issue_opened", { ...home, placement: "examples", sample_id: sampleNames[i] })}
              >
                {edition.city}
              </a>
            ))}
          </div>
          <details className="cover-examples">
            <summary>Try the front page editor</summary>
            {editions.map((edition, index) => {
              const story = index === 0 ? 1 : 0;
              return (
                <button key={edition.city} className="link" onClick={() => openCover(index, story)}>
                  {edition.stories[story].headline}
                </button>
              );
            })}
          </details>
        </div>
      </section>
      <section ref={pricing} id="pricing" className="plans">
        <div>
          <h2>
            One wedding.
            <br />
            One price.
          </h2>
          <p>Guests always take part for free.</p>
        </div>
        <div>
          <h3>Rehearsal</h3>
          <strong>Free</strong>
          <ul>
            <li>Custom wedding newspaper</li>
            <li>Up to 5 guest submissions</li>
            <li>Guest front pages to save</li>
            <li>Rehearsal QR card, venue screen and PDF proof</li>
          </ul>
          <Link className="btn" href="/studio/new" onClick={() => homeAction("create_wedding", "pricing")}>
            Start a rehearsal
          </Link>
        </div>
        <div>
          <h3>Wedding Edition</h3>
          <strong>
            {editionPrice} <small>USD once</small>
          </strong>
          <ul>
            <li>Up to 200 submissions</li>
            <li>Guest QR and printable table cards</li>
            <li>Live venue display and online reader</li>
            <li>Full A4 PDF without rehearsal labels</li>
          </ul>
          <Link className="link" href="/checkout" onClick={() => homeAction("price", "pricing")}>
            Preview checkout
          </Link>
        </div>
      </section>
      <section className="answers" id="questions">
        <h2>Good to know</h2>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="home-footer">
        <div className="logo">Guestpaper</div>
        <Link className="btn red" href="/studio/new" onClick={() => homeAction("create_wedding", "footer")}>
          Create a wedding
        </Link>
      </footer>
      <dialog
        ref={dialog}
        aria-label="Try a sample wedding"
        className={panel?.kind === "live" ? "live-dialog" : undefined}
        onClose={(event) => {
          if (event.target === event.currentTarget) setPanel(undefined);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        {panel && (
          <div className="panel">
            <div className="sample-bar">
              <strong>{event.couple}</strong>
              <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </div>
            {panel.kind === "live" && (
              <LiveDemo attempt={panel.attempt} onOpenPaper={() => openSamplePaper("demo")} />
            )}
            {panel.kind === "qr" && <DemoInvite sample={liveDemoSample} />}
            {panel.kind === "cover" && (
              <GuestEditor
                token=""
                example={event.stories[panel.story]}
                wedding={{
                  names: event.couple,
                  publication: samplePublication(event.city),
                  date: event.date,
                  availability: "open",
                  sample: sampleNames[panel.edition],
                  readerToken: "",
                }}
              />
            )}
          </div>
        )}
      </dialog>
    </main>
  );
}
