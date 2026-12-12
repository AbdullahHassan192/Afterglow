"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { editions, imagePath } from "./editions";
import CoverStudio from "./cover-studio";
import DemoInvite from "./guest/demo-invite";
import { sampleNames } from "./guest/shared";
import "./guest/invite.css";

function Seal() {
  const points = Array.from({ length: 96 }, (_, i) => {
    const angle = i * Math.PI / 48;
    const radius = i % 2 ? 94 : 99;
    return [100 + radius * Math.cos(angle), 100 + radius * Math.sin(angle)]
      .map(v => v.toFixed(2)).join(",");
  });
  return <svg aria-hidden="true" viewBox="0 0 200 200" className="seal">
    <polygon points={points.join(" ")} fill="currentColor" />
    <circle cx="100" cy="100" r="86" stroke="#ffe8ca" strokeWidth="1.5" fill="none" />
    <defs><path id="ring" d="M100 100m-62 0a62 62 0 1 1 124 0a62 62 0 1 1 -124 0" /></defs>
    <text fill="#fff9e6" fontSize="18.5" letterSpacing="2.4" fontWeight="550">
      <textPath href="#ring" textLength="388">SPECIAL EDITION ✦ SPECIAL EDITION ✦ </textPath>
    </text>
    <path fill="#fff9e6" d="M100 136Q51 102 62 79Q75 55 100 82Q125 55 138 79Q149 102 100 136" />
  </svg>;
}

function FrontPage() {
  const { stories, date, city } = editions[0];
  const [lead, second] = stories;
  return <div className="stack">
    <article className="paper">
      <div className="mast">The Wedding Times</div>
      <div className="dateline flex justify-between"><span>Vol. I, No. 1</span><span>{date}</span><span>{city}</span></div>
      <Image src={imagePath(lead.photo)} alt="Meher and Ali under a shower of petals" width={620} height={620} loading="eager" unoptimized />
      <h2>{lead.headline}</h2>
      <p>{lead.caption}</p>
      <div className="second-story">
        <Image src={imagePath(second.photo)} alt="" width={120} height={96} unoptimized />
        <div><h3>{second.headline}</h3><p>{second.caption}</p></div>
      </div>
      <div className="folio flex justify-between"><span>Photograph by {lead.by}</span><span>The wedding edition</span></div>
    </article>
    <Seal />
  </div>;
}

type Panel = { kind: "pricing" | "how" | "demo"; edition: number; story: number };

export default function Home() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  function open(kind: Panel["kind"], edition = 0, story = 0) {
    setPanel({ kind, edition, story });
    dialog.current?.showModal();
  }
  return <main className="shell">
    <header className="nav flex items-center justify-between">
      <div className="logo">Guestpaper</div>
      <nav className="flex items-center">
        <button onClick={() => open("how")}>How it works</button>
        <button onClick={() => open("pricing")}>Pricing</button>
        <Link className="account-link" href="/studio">My papers</Link>
        <Link className="btn" href="/studio/new">Create your paper <span aria-hidden="true">↗</span></Link>
      </nav>
    </header>
    <section className="hero">
      <div className="intro">
        <p className="kicker">The wedding newspaper</p>
        <h1>Your wedding<br />makes headlines.</h1>
        <p className="summary">Guests send photos and headlines for a live wedding newspaper and a printed edition you can keep.</p>
        <div className="flex items-center gap-7 actions">
          <button className="btn red" onClick={() => open("demo")}>Try the demo <span aria-hidden="true">→</span></button>
          <button className="link" onClick={() => open("pricing")}>Pricing · $39</button>
        </div>
      </div>
      <button className="feature" onClick={() => open("demo")} aria-label="Preview Meher and Ali’s wedding cover">
        <FrontPage />
      </button>
    </section>
    <section className="examples" aria-label="Try a story from another wedding">
      {editions.map((edition, index) => {
        const storyIndex = index === 0 ? 1 : 0;
        const story = edition.stories[storyIndex];
        return <button key={edition.city} onClick={() => open("demo", index, storyIndex)}>
          <Image src={imagePath(story.photo)} alt="" width={116} height={96} unoptimized />
          <span><em>{edition.city} · {edition.couple}</em><strong>{story.headline}</strong></span>
        </button>;
      })}
    </section>
    <button className="link mobile-how" onClick={() => open("how")}>How it works</button>
    <dialog ref={dialog} aria-labelledby="panel-title" onClose={event => {
      if (event.target === dialog.current) setPanel(null);
    }}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="panel">
        <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
        {panel && (panel.kind === "pricing" || panel.kind === "how" ?
          <div className="details">
            <div className="logo">Guestpaper</div>
            <h2 id="panel-title">{panel.kind === "pricing" ? "$39 per wedding" : "How it works"}</h2>
            {panel.kind === "pricing" ?
              <p>Making a personal front page is free. The planned $39 wedding edition will include a guest QR code, up to 200 stories, a live screen and a print-ready PDF. This preview takes no payment.</p> :
              <p>Guests send a photo and headline to the couple. Approved stories appear on the venue screen and in the paper guests can read on their phones. Try the demo to send and publish a story.</p>}
            <button className="btn red" onClick={() => open("demo")}>Try the demo →</button>
          </div> :
          <div className="demo-workspace">
            <header className="demo-heading">
              <h2 id="panel-title">{editions[panel.edition].couple}</h2>
              <p>{editions[panel.edition].city} · {editions[panel.edition].date}</p>
            </header>
            <DemoInvite key={panel.edition} sample={sampleNames[panel.edition]} />
            <details className="demo-cover">
              <summary>Try a personal cover</summary>
              <CoverStudio initial={panel} headingId="demo-cover-title" />
            </details>
          </div>
        )}
      </div>
    </dialog>
  </main>;
}
