"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { joinPath, readerPath, rotatesOne } from "../guest/shared";
import type { PublishedEdition, PublishedStory } from "./edition";
import { useEdition } from "./use-edition";

export function PaperNotice({ unavailable = false }: { unavailable?: boolean }) {
  return (
    <main className="publication-notice">
      <Link href="/" className="publication-brand">
        Guestpaper
      </Link>
      <h1>
        {unavailable ? "The newspaper is temporarily unavailable" : "This newspaper link is no longer active"}
      </h1>
      <p>{unavailable ? "Reload this page to try again." : "Ask the couple for the current link."}</p>
    </main>
  );
}

export function LiveEdition({
  token,
  initial,
  screen,
}: {
  token: string;
  initial: PublishedEdition;
  screen: boolean;
}) {
  const { edition, reconnecting } = useEdition(token, initial);
  if (!edition) return <PaperNotice />;
  const stories = edition.opening ? [...edition.stories, edition.opening] : edition.stories;
  return screen ? (
    <VenueScreen token={token} edition={edition} stories={stories} reconnecting={reconnecting} />
  ) : (
    <Reader edition={edition} stories={stories} reconnecting={reconnecting} />
  );
}

function Masthead({ edition, reconnecting }: { edition: PublishedEdition; reconnecting: boolean }) {
  return (
    <header className="edition-masthead">
      <div className="edition-topline">
        <span>{edition.names}</span>
        <span className="edition-live" role="status">
          {reconnecting ? "Reconnecting…" : edition.mode === "Demo wedding" ? "Sample wedding" : edition.mode}
        </span>
      </div>
      <h1 style={edition.masthead.length > 30 ? { fontSize: "min(4.15vw,7vh)" } : undefined}>
        {edition.masthead}
      </h1>
      <div className="edition-dateline">
        {edition.venue && <span>{edition.venue}</span>}
        <span className="edition-date">{edition.date}</span>
      </div>
    </header>
  );
}

function Photograph({ story }: { story: PublishedStory }) {
  const [broken, setBroken] = useState(false);
  if (!story.photo) return null;
  if (broken)
    return (
      <button className="link" onClick={() => setBroken(false)}>
        Photo unavailable · Retry
      </button>
    );
  return (
    <img
      className="edition-photo"
      src={story.photo}
      alt={story.headline}
      loading="lazy"
      onError={() => setBroken(true)}
      referrerPolicy="no-referrer"
      style={{ objectPosition: `${story.crop}% ${story.crop}%` }}
    />
  );
}

function StoryArticle({
  story,
  supporting = false,
  reader = false,
}: {
  story: PublishedStory;
  supporting?: boolean;
  reader?: boolean;
}) {
  const photo = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [shared, setShared] = useState("");
  async function share() {
    const url = location.href.split("#")[0] + "#story-" + story.id;
    try {
      if (navigator.share) await navigator.share({ title: story.headline, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared("Link copied");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setShared(url);
    }
  }
  const Heading = supporting ? "h3" : "h2";
  return (
    <article id={"story-" + story.id} className={"edition-article" + (story.photo ? " has-photo" : "")}>
      {reader && story.photo ? (
        <>
          <button
            className="enlarge"
            onClick={() => {
              setExpanded(true);
              photo.current?.showModal();
            }}
            aria-label={"Enlarge photo for " + story.headline}
          >
            <Photograph story={story} />
          </button>
          <dialog
            className="lightbox"
            ref={photo}
            aria-label={story.headline}
            onClick={() => photo.current?.close()}
          >
            <button className="close" aria-label="Close photo">
              ×
            </button>
            {expanded && <img src={story.photo} alt={story.headline} />}
          </dialog>
        </>
      ) : (
        <Photograph story={story} />
      )}
      <div className="edition-story-text">
        <Heading>{story.headline}</Heading>
        {story.byline && <p className="edition-byline">By {story.byline}</p>}
        {story.caption && <p className="edition-caption">{story.caption}</p>}
        {reader && (
          <button className="link reader-share" onClick={share}>
            {shared || "Share story"}
          </button>
        )}
      </div>
    </article>
  );
}

function FirstEdition({ edition }: { edition: PublishedEdition }) {
  return (
    <section className="edition-empty">
      <h2>Celebrating {edition.names}</h2>
      <p>Guest stories will appear here as the editors publish them.</p>
    </section>
  );
}

export function Reader({
  edition,
  stories,
  reconnecting,
}: {
  edition: PublishedEdition;
  stories: PublishedStory[];
  reconnecting: boolean;
}) {
  const [query, setQuery] = useState("");
  const matches = stories.filter((s) =>
    [s.headline, s.caption, s.byline].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [lead, ...support] = matches;
  const invite =
    edition.availability === "open" ? (
      <Link className="link" href={joinPath(edition.joinToken)}>
        Send a story
      </Link>
    ) : (
      <span>{edition.availability === "full" ? "Submissions full" : "Submissions paused"}</span>
    );
  return (
    <main className="live-edition edition-reader" id="top">
      <Masthead edition={edition} reconnecting={reconnecting} />
      {edition.editorNote && <p className="edition-note">{edition.editorNote}</p>}
      <div className="reader-tools">
        {stories.length > 3 ? (
          <input
            type="search"
            placeholder="Find a story or guest"
            aria-label="Find a story or guest"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : (
          <span>{stories.length === 1 ? "1 story" : stories.length + " stories"}</span>
        )}
        {invite}
      </div>
      <div className={"reader-stories" + (support.length ? " has-support" : "")}>
        {lead ? (
          <StoryArticle key={lead.id} story={lead} reader />
        ) : query ? (
          <p>No stories match. Try a name or another word.</p>
        ) : (
          <FirstEdition edition={edition} />
        )}
        {support.length > 0 && (
          <section className="reader-support" aria-label="More stories">
            {support.slice(0, 2).map((story) => (
              <StoryArticle key={story.id} story={story} supporting reader />
            ))}
          </section>
        )}
      </div>
      {support.length > 2 && (
        <section className="reader-inside">
          {support.slice(2).map((story) => (
            <StoryArticle key={story.id} story={story} supporting reader />
          ))}
        </section>
      )}
      <footer className="edition-footer">
        <Link className="publication-brand" href="/">
          Guestpaper
        </Link>
        <a className="link" href="#top">
          Back to top
        </a>
      </footer>
    </main>
  );
}

function JoinCode({ path, open }: { path: string; open: boolean }) {
  const [code, setCode] = useState("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(new URL(path, location.origin).href, { width: 384, margin: 4, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setCode(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);

  return (
    <div className="screen-join">
      <Link href={path}>
        {code && (
          <img src={code} width={192} height={192} alt={open ? "Guest join QR code" : "Newspaper QR code"} />
        )}
        <span>{open ? "Scan to send a story" : "Scan to read the newspaper"}</span>
      </Link>
    </div>
  );
}

// Size the type against the real photo, names and available projector height.
function fitStories(root: HTMLElement) {
  for (const article of root.querySelectorAll<HTMLElement>(".edition-article")) {
    const heading = article.querySelector<HTMLElement>("h2,h3")!;
    const caption = article.querySelector<HTMLElement>(".edition-caption");
    heading.style.fontSize = "";
    if (caption) caption.style.display = "";
    const over = () => article.scrollHeight > article.clientHeight + 1;
    let size = parseFloat(getComputedStyle(heading).fontSize);
    if (over() && caption) caption.style.display = "none";
    while (over() && size > 12) heading.style.fontSize = (size -= 1) + "px";
  }
}

function VenueScreen({
  edition,
  stories,
  reconnecting,
  token,
}: {
  edition: PublishedEdition;
  stories: PublishedStory[];
  reconnecting: boolean;
  token: string;
}) {
  const [lead, ...support] = stories;
  const [held, setHeld] = useState(false);
  const [slide, setSlide] = useState(false);
  const [shown, setShown] = useState(lead?.id);
  const [group, setGroup] = useState(0);
  const single = rotatesOne(edition.screen_layout);
  const gallery=edition.screen_layout==="gallery";
  const paused = held || edition.rotation_paused || reconnecting || slide;
  const index = Math.max(
    0,
    stories.findIndex((s) => s.id === shown),
  );
  const current = stories[index];
  const open = edition.availability === "open";
  const path = open ? joinPath(edition.joinToken) : readerPath(token);
  const total = Math.ceil(support.length / 3);
  const start = (group % (total || 1)) * 3;

  useEffect(() => {
    if (!paused || !stories.some((story) => story.id === shown)) {
      setShown(lead?.id);
      setGroup(0);
    }
  }, [lead?.id, paused, single]); // Hold the displayed ID across incoming approvals.

  useEffect(() => {
    if (paused || (single ? stories.length < 2 : total < 2)) return;
    const timer = setTimeout(() => {
      if (single) setShown(stories[(index + 1) % stories.length].id);
      else setGroup((g) => g + 1);
    }, 12000);
    return () => clearTimeout(timer);
  }, [single, paused, index, group, total, stories.length, lead?.id]);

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
    } catch {
      setFullscreenError(true);
    }
  }

  useEffect(() => {
    const root = screen.current!;
    let active = true;
    const resize = () => {
      if (active && innerWidth > innerHeight) fitStories(root);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    void document.fonts.ready.then(resize);
    resize();
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [edition, shown, group, slide]);

  return (
    <main ref={screen} className={"live-edition venue-screen venue-" + edition.screen_layout+(single?" venue-single":" venue-broadsheet")}>
      <Masthead edition={edition} reconnecting={reconnecting} />
      <div className={"screen-body" + (slide ? " join-slide" : "")}>
        {slide ? (
          <div className="edition-empty">
            <h2>{open ? "Make your own front page" : "Read our wedding newspaper"}</h2>
            <p>
              {open
                ? "Scan the code, choose a photo and tell us what we missed."
                : "Thank you for sharing the day with us."}
            </p>
          </div>
        ) : !lead ? (
          <FirstEdition edition={edition} />
        ) : gallery && support.length ? (
          <div className="photo-wall">
            {[lead,...support.slice(start,start+3)].map(s=><StoryArticle key={s.id} story={s}/>)}
          </div>
        ) : single ? (
          <StoryArticle key={current.id} story={current} />
        ) : (
          <div className={"screen-broadsheet" + (support.length ? " has-support" : "")}>
            <StoryArticle key={lead.id} story={lead} />
            {support.length > 0 && (
              <section className="screen-support" aria-label="More stories">
                {support.slice(start, start + 3).map((story) => (
                  <StoryArticle key={story.id} story={story} supporting />
                ))}
              </section>
            )}
          </div>
        )}
        <aside className="screen-rail">
          <JoinCode key={path} path={path} open={open} />
          <div className="project-controls">
            <button onClick={() => setSlide(!slide)}>{slide ? "Show stories" : "Enlarge QR"}</button>
            {!slide && single && stories.length > 1 && (
              <>
                <button
                  onClick={() => {
                    setHeld(true);
                    setShown(stories[(index + stories.length - 1) % stories.length].id);
                  }}
                >
                  Previous
                </button>
                <button
                  onClick={() => {
                    setHeld(true);
                    setShown(stories[(index + 1) % stories.length].id);
                  }}
                >
                  Next
                </button>
                {held && <button onClick={() => setHeld(false)}>Show latest</button>}
              </>
            )}
            {canFullscreen && (
              <button onClick={() => void toggleFullscreen()}>
                {fullscreen ? "Exit full screen" : "Full screen"}
              </button>
            )}
          </div>
          {fullscreenError && <p role="alert">Couldn't open full screen.</p>}
        </aside>
      </div>
    </main>
  );
}
