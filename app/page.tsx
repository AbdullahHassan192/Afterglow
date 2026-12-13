"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { track, useAnalyticsAllowed, useAnalyticsView } from "./analytics/browser";
import { editionPrice, weddingEdition } from "./checkout/offer";
import { editions, imagePath } from "./editions";
import GuestEditor from "./guest/editor";
import "./home.css";
import "./guest/guest.css";
import DemoInvite from "./guest/demo-invite";
import { sampleNames, samplePublication } from "./guest/shared";
import "./guest/invite.css";

function Seal() {
  const points = Array.from({ length: 96 }, (_, i) => {
    const angle = (i * Math.PI) / 48;
    const radius = i % 2 ? 94 : 99;
    return [100 + radius * Math.cos(angle), 100 + radius * Math.sin(angle)].map((v) => v.toFixed(2)).join(",");
  });
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" className="seal">
      <polygon points={points.join(" ")} fill="currentColor" />
      <circle cx="100" cy="100" r="86" stroke="#ffe8ca" strokeWidth="1.5" fill="none" />
      <defs>
        <path id="ring" d="M100 100m-62 0a62 62 0 1 1 124 0a62 62 0 1 1 -124 0" />
      </defs>
      <text fill="#fff9e6" fontSize="18.5" letterSpacing="2.4" fontWeight="550">
        <textPath href="#ring" textLength="388">
          SPECIAL EDITION ✦ SPECIAL EDITION ✦{" "}
        </textPath>
      </text>
      <path fill="#fff9e6" d="M100 136Q51 102 62 79Q75 55 100 82Q125 55 138 79Q149 102 100 136" />
    </svg>
  );
}

function FrontPage() {
  const { stories, date, city } = editions[0];
  const [lead, second] = stories;
  return (
    <div className="stack">
      <article className="paper">
        <div className="mast">The Wedding Times</div>
        <div className="dateline flex justify-between">
          <span>Vol. I, No. 1</span>
          <span>{date}</span>
          <span>{city}</span>
        </div>
        <Image
          src={imagePath(lead.photo)}
          alt="Meher and Ali under a shower of petals"
          width={620}
          height={620}
          loading="eager"
          unoptimized
        />
        <h2>{lead.headline}</h2>
        <p>{lead.caption}</p>
        <div className="second-story">
          <Image src={imagePath(second.photo)} alt="" width={120} height={96} unoptimized />
          <div>
            <h3>{second.headline}</h3>
            <p>{second.caption}</p>
          </div>
        </div>
        <div className="folio flex justify-between">
          <span>Photograph by {lead.by}</span>
          <span>The wedding edition</span>
        </div>
      </article>
      <Seal />
    </div>
  );
}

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
    "Yes. Keep the guest link open or reopen it later. Each submission counts, even if the same guest sends several stories. Rehearsals allow five test submissions.",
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
type Panel = { edition: number; story: number; room: boolean };

function Walkthrough({ tryStory }: { tryStory: () => void }) {
  const [stage, setStage] = useState(0);
  const [single, setSingle] = useState(false);
  const steps = [
    [
      "A front page for every guest",
      "Guests scan your code and take or choose a photo. Guests can save their own cover straight away, even if they keep the photo private.",
    ],
    [
      "You choose what goes public",
      "Read the story, fix a typo or give a trusted friend the review link. Only approved stories reach your guests.",
    ],
    [
      "The room sees the story",
      "Show one photograph at a time or a whole front page. Guests can also read along on their phones.",
    ],
  ];
  const [lead, story] = editions[0].stories;
  return (
    <section className="tour" id="how">
      <div className="tour-steps">
        <h2>How it works</h2>
        {steps.map(([heading, copy], i) => (
          <button key={heading} aria-pressed={stage === i} onClick={() => setStage(i)}>
            <span>{i + 1}</span>
            <strong>{heading}</strong>
            {stage === i && <p>{copy}</p>}
          </button>
        ))}
        <button className="link" onClick={tryStory}>
          Try this story yourself
        </button>
      </div>
      <div className="tour-scene">
        {stage === 0 ? (
          <div className="field-print">
            <img src={imagePath(story.photo)} alt="Grandma and the best man dancing" />
            <div className="small-page">
              <b>The Wedding Times</b>
              <small>Lahore, 12 December 2026</small>
              <img src={imagePath(story.photo)} alt="" />
              <strong>{story.headline}</strong>
              <p>{story.caption}</p>
              <i>By Zara</i>
            </div>
          </div>
        ) : stage === 1 ? (
          <div className="tour-review">
            <small>Waiting for review</small>
            <img src={imagePath(story.photo)} alt="Grandma teaching the best man to dance" />
            <h3>{story.headline}</h3>
            <p>{story.caption}</p>
            <i>By Zara</i>
            <button className="btn red" onClick={() => setStage(2)}>
              Approve this example
            </button>
          </div>
        ) : (
          <div className="tour-projection">
            <div className="little-screen">
              <b>The Wedding Times</b>
              <div className={single ? "one" : "several"}>
                {(single ? [story] : [story, lead]).map((s) => (
                  <article key={s.photo}>
                    <img src={imagePath(s.photo)} alt="" />
                    <strong>{s.headline}</strong>
                  </article>
                ))}
              </div>
            </div>
            <button className="link" onClick={() => setSingle(!single)}>
              {single ? "Show multiple stories" : "Show a single story"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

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
  function homeAction(cta: "solo_demo" | "qr_demo" | "create_wedding" | "sign_in" | "price", placement: "nav" | "hero" | "examples" | "walkthrough" | "pricing" | "footer" | "demo") {
    track("home_cta_clicked", { ...home, cta, placement });
  }
  function open(edition = 0, story = 1, room = false, placement: Parameters<typeof homeAction>[1] = "hero") {
    homeAction(room ? "qr_demo" : "solo_demo", placement);
    if (placement === "examples") track("sample_issue_opened", { ...home, placement, sample_id: sampleNames[edition] });
    setPanel({ edition, story, room });
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  const event = editions[panel?.edition ?? 0];
  return (
    <main className="shell landing">
      <header className="nav flex items-center justify-between">
        <div className="logo">Guestpaper</div>
        <nav className="flex items-center">
          <a className="desktop-nav" href="#how">
            How it works
          </a>
          <a className="desktop-nav" href="#pricing">
            Pricing
          </a>
          <Link href="/studio" onClick={() => homeAction("sign_in", "nav")}>My weddings</Link>
          <Link className="btn" href="/studio/new" onClick={() => homeAction("create_wedding", "nav")}>
            Create a wedding
          </Link>
        </nav>
      </header>
      <section className="hero">
        <div className="intro">
          <p className="kicker">A newspaper written by your guests</p>
          <h1>
            Your wedding
            <br />
            makes headlines.
          </h1>
          <p className="summary">
            Guests scan a QR code and turn a photo into their own front page. You choose which stories go on screen
            and into the newspaper you keep.
          </p>
          <div className="flex items-center gap-7 actions">
            <button className="btn red" onClick={() => open()}>
              Try a guest story
            </button>
            <a className="link" href="#how">
              How it works
            </a>
          </div>
          <p className="price-line">
            Free to rehearse. <a href="#pricing" onClick={() => homeAction("price", "hero")}>{editionPrice} once per wedding.</a>
          </p>
        </div>
        <a
          className="feature"
          href="/api/sample/lahore"
          target="_blank"
          rel="noreferrer"
          aria-label="Open Meher and Ali’s wedding newspaper PDF"
          onClick={() => track("sample_pdf_opened", { ...home, placement: "hero", sample_id: "lahore" })}
        >
          <FrontPage />
        </a>
      </section>
      <section className="examples" aria-label="Make a front page from a sample wedding">
        {editions.map((edition, index) => {
          const storyIndex = index === 0 ? 1 : 0;
          const story = edition.stories[storyIndex];
          return (
            <button key={edition.city} onClick={() => open(index, storyIndex, false, "examples")}>
              <Image src={imagePath(story.photo)} alt="" width={116} height={96} unoptimized />
              <span>
                <em>
                  {edition.city} · {edition.couple}
                </em>
                <strong>{story.headline}</strong>
              </span>
            </button>
          );
        })}
      </section>
      <Walkthrough tryStory={() => open(0, 1, false, "walkthrough")} />
      <section className="morning">
        <div className="morning-photo">
          <img
            loading="lazy"
            src={imagePath("toast")}
            alt="Three generations raising their glasses under the olive trees"
          />
          <p>A toast under the olive trees, photographed by Elena</p>
        </div>
        <div>
          <h2>The stories you missed, ready to print.</h2>
          <p>
            Send the link around once more over breakfast. Pick a lead story, check each page and download your
            wedding newspaper as an A4 PDF.
          </p>
          <h3>Read a sample edition</h3>
          <div className="issue-links">
            {editions.map((e, i) => (
              <a
                key={e.city}
                className="link"
                target="_blank"
                rel="noreferrer"
                href={"/examples/" + sampleNames[i]}
                onClick={() => track("sample_issue_opened", { ...home, placement: "examples", sample_id: sampleNames[i] })}
              >
                {e.city} ↗
              </a>
            ))}
          </div>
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
            <li>5 test submissions</li>
            <li>Guest front pages to save</li>
            <li>Test QR card, screen and PDF proof</li>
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
          <p>Test mode. Use a Stripe test card.</p>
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
        <button className="link" onClick={() => open(0, 1, true, "footer")}>
          Try on two devices
        </button>
        <Link className="btn red" href="/studio/new" onClick={() => homeAction("create_wedding", "footer")}>
          Create a wedding
        </Link>
      </footer>
      <dialog
        ref={dialog}
        aria-label="Try a sample wedding"
        onClose={(e) => {
          if (e.target === dialog.current) setPanel(undefined);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        {panel && (
          <div className="panel">
            <div className="sample-bar">
              <strong>{event.couple}</strong>
              <button className="link" onClick={() => open(panel.edition, panel.story, !panel.room, "demo")}>
                {panel.room ? "Try a guest story" : "Try on two devices"}
              </button>
              <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </div>
            {panel.room ? (
              <DemoInvite key={event.city} sample={sampleNames[panel.edition]} />
            ) : (
              <GuestEditor
                key={event.city}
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
