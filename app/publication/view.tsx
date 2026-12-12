"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { joinPath } from "../guest/shared";
import type { PublishedEdition, PublishedStory } from "./edition";
import { useEdition } from "./use-edition";

export function PaperNotice({ unavailable = false }: { unavailable?: boolean }) {
  return <main className="publication-notice">
    <Link href="/" className="publication-brand">Guestpaper</Link>
    <h1>{unavailable ? "The paper is temporarily unavailable" : "This paper link is no longer active"}</h1>
    <p>{unavailable ? "Reload this page to try again." : "Ask the couple for the current link."}</p>
  </main>;
}

export function LiveEdition({ token, initial, screen }: { token: string; initial: PublishedEdition; screen: boolean }) {
  const { edition, reconnecting } = useEdition(token, initial);
  if (!edition) return <PaperNotice />;
  const stories = edition.opening ? [...edition.stories, edition.opening] : edition.stories;
  return screen ? <VenueScreen edition={edition} stories={stories} reconnecting={reconnecting} />
    : <Reader edition={edition} stories={stories} reconnecting={reconnecting} />;
}

function Masthead({ edition, reconnecting }: { edition: PublishedEdition; reconnecting: boolean }) {
  return <header className="edition-masthead">
    <div className="edition-topline">
      <span>{edition.names}</span>
      <span className="edition-live" role="status">{reconnecting ? "Reconnecting…" : edition.mode}</span>
    </div>
    <h1>{edition.masthead}</h1>
    <div className="edition-dateline">
      {edition.venue && <span>{edition.venue}</span>}
      <span className="edition-date">{edition.date}</span>
    </div>
  </header>;
}

function Photograph({ story }: { story: PublishedStory }) {
  if (!story.photo) return null;
  return <img className="edition-photo" src={story.photo} alt="" referrerPolicy="no-referrer"
    style={{ objectPosition: `${story.crop}% ${story.crop}%` }} />;
}

function StoryArticle({ story, supporting = false }: { story: PublishedStory; supporting?: boolean }) {
  const Heading = supporting ? "h3" : "h2";
  return <article className={"edition-article" + (story.photo ? " has-photo" : "")}>
    <Photograph story={story} />
    <div className="edition-story-text">
      <Heading>{story.headline}</Heading>
      {story.byline && <p className="edition-byline">By {story.byline}</p>}
      {story.caption && <p className="edition-caption">{story.caption}</p>}
    </div>
  </article>;
}

function FirstEdition({ edition }: { edition: PublishedEdition }) {
  return <section className="edition-empty">
    <h2>Celebrating {edition.names}</h2>
    <p>Guest stories will appear here as the editors publish them.</p>
  </section>;
}

function Reader({ edition, stories, reconnecting }: { edition: PublishedEdition; stories: PublishedStory[]; reconnecting: boolean }) {
  const [lead, ...support] = stories;
  return <main className="live-edition edition-reader">
    <Masthead edition={edition} reconnecting={reconnecting} />
    {edition.editorNote && <p className="edition-note">{edition.editorNote}</p>}
    <div className={"reader-stories" + (support.length ? " has-support" : "")}>
      {lead ? <StoryArticle story={lead} /> : <FirstEdition edition={edition} />}
      {support.length > 0 && <section className="reader-support" aria-label="More stories">
        {support.map(story => <StoryArticle key={story.id} story={story} supporting />)}
      </section>}
    </div>
    <footer className="edition-footer">
      <Link className="publication-brand" href="/">Guestpaper</Link>
      <Link className="btn red" href={joinPath(edition.joinToken)}>Send a story</Link>
    </footer>
  </main>;
}

function JoinCode({ token }: { token: string }) {
  const [code, setCode] = useState("");
  const path = joinPath(token);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(new URL(path, location.origin).href, { width: 384, margin: 4, errorCorrectionLevel: "M" })
      .then(url => { if (active) setCode(url); }).catch(() => {});
    return () => { active = false; };
  }, [path]);

  return <div className="screen-join">
    <Link href={path}>
      {code && <img src={code} width={192} height={192} alt="Guest join QR code" />}
      <span>{code ? "Scan to send a story" : "Send a story"}</span>
    </Link>
  </div>;
}

function RotatingStory({ stories, paused }: { stories: PublishedStory[]; paused: boolean }) {
  const lead = stories[0];
  const [shown, setShown] = useState(lead.id);
  const index = Math.max(0, stories.findIndex(story => story.id === shown));
  const next = stories[(index + 1) % stories.length].id;
  useEffect(() => {
    if (paused || stories.length < 2) return;
    const timer = setTimeout(() => setShown(next), 12000);
    return () => clearTimeout(timer);
  }, [index, next, paused, stories.length]);

  return <StoryArticle story={stories[index]} />;
}

function VenueScreen({ edition, stories, reconnecting }: { edition: PublishedEdition; stories: PublishedStory[]; reconnecting: boolean }) {
  const [lead, ...support] = stories;
  const screen = useRef<HTMLElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);

  useEffect(() => {
    setCanFullscreen(document.fullscreenEnabled);
    const change = () => setFullscreen(document.fullscreenElement === screen.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  async function toggleFullscreen() {
    setFullscreenError(false);
    try {
      if (fullscreen) await document.exitFullscreen();
      else await screen.current?.requestFullscreen();
    } catch { setFullscreenError(true); }
  }

  return <main ref={screen} className={"live-edition venue-screen venue-" + edition.screen_layout}>
    <Masthead edition={edition} reconnecting={reconnecting} />
    <div className="screen-body">
      {!lead ? <FirstEdition edition={edition} /> : edition.screen_layout === "single"
        ? <RotatingStory key={lead.id} stories={stories} paused={edition.rotation_paused || reconnecting} />
        : <div className={"screen-broadsheet" + (support.length ? " has-support" : "")}>
          <StoryArticle story={lead} />
          {support.length > 0 && <section className="screen-support" aria-label="More stories">
            {support.slice(0, 4).map(story => <StoryArticle key={story.id} story={story} supporting />)}
          </section>}
        </div>}
      <aside className="screen-rail">
        <JoinCode key={edition.joinToken} token={edition.joinToken} />
        {canFullscreen && <button type="button" className="link" onClick={() => void toggleFullscreen()}>
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>}
        {fullscreenError && <p role="alert">Couldn't open full screen.</p>}
      </aside>
    </div>
  </main>;
}
