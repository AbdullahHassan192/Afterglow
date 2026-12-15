"use client";

import {defaultProjector} from "../guest/presentation";
import {Gallery} from "../wall";
import Link from "next/link";
import { Brand } from "../brand";
import QRCode from "qrcode";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { track, useAnalyticsAllowed, useAnalyticsView } from "../analytics/browser";
import { analyticsMode, withGuestSource } from "../analytics/events";
import {words} from "../guest/languages";
import { isUUID, joinPath, newId, readerPath, rotatesOne } from "../guest/shared";
import type { PublishedEdition, PublishedStory } from "./edition";
import { useEdition } from "./use-edition";

export function PaperNotice({ unavailable = false, screen = false }: { unavailable?: boolean; screen?: boolean }) {
  useAnalyticsView("publication_unavailable_viewed", { surface: screen ? "screen" : "reader", actor_role: screen ? "display" : "reader", mode: "unknown",
    error_code: unavailable ? "unavailable" : "expired" }, "publication-unavailable");
  return (
    <main className="publication-notice">
      <Brand />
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
  samples = false,
}: {
  token: string;
  initial: PublishedEdition;
  screen: boolean;
  samples?: boolean;
}) {
  const { edition, reconnecting } = useEdition(token, initial, samples);
  useAnalyticsView("reader_viewed", { ...initial.analytics, actor_role: "reader", surface: "reader",
    mode: analyticsMode(initial.mode === "Demo wedding", initial.mode === "Live"),
    approved_count: edition?.stories.length, ui_language: edition?.language }, !screen && !!edition && (initial.analytics?.room_id ?? "reader"));
  if (!edition) return <PaperNotice screen={screen} />;
  const stories = edition.opening ? [...edition.stories, edition.opening] : edition.stories;
  return screen ? (
    <VenueScreen token={token} edition={edition} stories={stories} reconnecting={reconnecting} analytics={initial.analytics} initialGuestStory={initial.stories.length > 0} />
  ) : (
    <Reader edition={edition}
      // Lead with the couple's cover story, like the printed front page.
      stories={edition.opening ? [edition.opening,...edition.stories] : stories}
      reconnecting={reconnecting} />
  );
}

function Masthead({ edition, reconnecting }: { edition: PublishedEdition; reconnecting: boolean }) {
  return (
    <header className="edition-masthead">
      <div className="edition-topline">
        <span>{edition.names}</span>
        <span className="edition-live" role="status">
          {reconnecting ? "Reconnecting…" : edition.mode === "Demo wedding" ? "Example" : edition.mode}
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
        Photo unavailable. Retry
      </button>
    );
  return (
    <img
      className="edition-photo"
      data-guest-story={isUUID(story.id) ? story.id : undefined}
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
      <p>Guest photos will appear here as the couple approves them.</p>
    </section>
  );
}

export function Reader({
  example,
  edition,
  stories,
  reconnecting,
}: {
  example?:string;
  edition: PublishedEdition;
  stories: PublishedStory[];
  reconnecting: boolean;
}) {
  const labels=words(edition.language);
  const [query, setQuery] = useState("");
  const matches = stories.filter((s) =>
    [s.headline, s.caption, s.byline].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [lead, ...support] = matches;
  const invite = example ? <Link className="link" href="/studio/new">Start a rehearsal</Link> :
    edition.availability === "open" ? (
      <Link className="link" href={withGuestSource(joinPath(edition.joinToken), "reader_cta")}>
        {labels.invite}
      </Link>
    ) : (
      <span>{edition.availability === "full" ? "Submissions full" : "Submissions paused"}</span>
    );
  return (
    <main className="live-edition edition-reader" id="top" lang={edition.language} dir={edition.language==="ur"?"rtl":"ltr"}>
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
        <Brand />
        {example && <Link className="link" href="/examples">All sample editions</Link>}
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
        <span>{open ? "Scan to share a photo" : "Scan to read the newspaper"}</span>
      </Link>
    </div>
  );
}

function VenueScreen({
  edition,
  stories,
  reconnecting,
  token,
  analytics,
  initialGuestStory,
}: {
  edition: PublishedEdition;
  stories: PublishedStory[];
  reconnecting: boolean;
  token: string;
  analytics?: PublishedEdition["analytics"];
  initialGuestStory: boolean;
}) {
  const lead=stories[0];
  const [held, setHeld] = useState(false);
  const [slide, setSlide] = useState(false);
  const [shown, setShown] = useState(lead?.id);
  const lastStep=useRef(edition.screen_step??0);
  const lastScene=useRef(edition.screen_scene);
  const appearance = {...defaultProjector,...edition.projector_style};
  const custom = appearance.custom;
  const single = custom ? appearance.count === 1 : rotatesOne(edition.screen_layout);
  const gallery=edition.screen_layout==="gallery";
  const intermission=edition.screen_scene==="intermission";
  const paused = held || edition.rotation_paused || reconnecting || slide || intermission;
  const interval=(edition.screen_interval??12)*1000;
  const index = Math.max(
    0,
    stories.findIndex((s) => s.id === shown),
  );
  const current = stories[index];
  const open = edition.availability === "open";
  const path = open ? withGuestSource(joinPath(edition.joinToken), "projector_qr") : readerPath(token);
  const groupSize = single?1:Math.min(stories.length||1,custom ? appearance.count : edition.screen_count??3);
  useEffect(()=>{
    if(edition.screen_scene!==lastScene.current){
      lastScene.current=edition.screen_scene;
      setSlide(edition.screen_scene==="join");
    }
  },[edition.screen_scene]);
  useEffect(()=>{
    if(edition.screen_scene==="join")setSlide(true);
  },[]);
  useEffect(()=>{
    const step=edition.screen_step??0;
    const delta=step-lastStep.current;
    lastStep.current=step;
    if (!delta || !stories.length) return;
    setShown(previous=>{
        const i=Math.max(0,stories.findIndex(story=>story.id===previous));
        return stories[((i+delta*groupSize)%stories.length+stories.length)%stories.length].id;
      });

  },[edition.screen_step,groupSize,stories]);

  useEffect(() => {
    if (!paused || !stories.some((story) => story.id === shown)) {
      setShown(lead?.id);

    }
  }, [lead?.id, paused, single]); // Hold the displayed ID across incoming approvals.

  useEffect(() => {
    if (paused || stories.length<=groupSize) return;
    const timer = setTimeout(() => {
      setShown(stories[(index + groupSize) % stories.length].id);
    }, interval);
    return () => clearTimeout(timer);
  }, [single, paused, index, groupSize, stories.length, lead?.id,interval]);

  const screen = useRef<HTMLElement>(null);
  const [screenSession] = useState(newId);
  const [iframe, setIframe] = useState<boolean>();
  const measurementAllowed = useAnalyticsAllowed();
  const screenAnalytics = { ...analytics, actor_role: "display", surface: "screen", screen_session_id: screenSession,
    mode: analyticsMode(edition.mode === "Demo wedding", edition.mode === "Live"), iframe_preview: iframe, layout: edition.screen_layout } as const;
  useEffect(() => { setIframe(window.parent !== window); }, []);
  useAnalyticsView("screen_ready", { ...screenAnalytics, approved_count: edition.stories.length, has_opening_story: !!edition.opening }, iframe !== undefined && screenSession);
  const observeLoadedStories = useEffectEvent(() => {
    if (document.hidden || iframe === undefined) return;
    for (const image of screen.current?.querySelectorAll<HTMLImageElement>("img[data-guest-story]") ?? []) {
      const story = image.dataset.guestStory;
      if (story && image.complete && image.naturalWidth) {
        track("screen_first_story_rendered", { ...screenAnalytics, story_key: story, first_story_present_on_load: initialGuestStory }, { once: screenSession });
        return;
      }
    }
  });
  useEffect(() => {
    if (!measurementAllowed || iframe === undefined) return;
    const element = screen.current;
    const check = () => observeLoadedStories();
    check();
    element?.addEventListener("load", check, true);
    document.addEventListener("visibilitychange", check);
    return () => {
      element?.removeEventListener("load", check, true);
      document.removeEventListener("visibilitychange", check);
    };
  }, [measurementAllowed, iframe, shown, groupSize, slide, intermission, edition]);
  const lastConnection = useRef(false);
  const reportConnection = useEffectEvent((state: boolean) => track("screen_connection_changed", { ...screenAnalytics, state: state ? "reconnecting" : "recovered" }));
  useEffect(() => {
    if (lastConnection.current === reconnecting) return;
    lastConnection.current = reconnecting;
    reportConnection(reconnecting);
  }, [reconnecting]);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);

  useEffect(() => {
    setCanFullscreen(document.fullscreenEnabled);
    const change = () => setFullscreen(document.fullscreenElement === screen.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  // The whole room sees the projector, so its buttons and the cursor fade out after a few still seconds
  // and come back when the mouse moves or a key is pressed. Previews in the studio never show them.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), 3000);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), 3000);
    };
    const events = ["pointermove", "pointerdown", "keydown", "focusin"] as const;
    for (const event of events) window.addEventListener(event, wake);
    return () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, wake);
    };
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

  return (
    <main ref={screen} style={custom?{background:appearance.background,color:appearance.ink}:undefined}
      className={"live-edition venue-screen venue-" + edition.screen_layout+(single?" venue-single":" venue-broadsheet")+
        (custom?" venue-custom":"")+(custom&&!appearance.masthead?" no-masthead":"")+(idle||iframe?" controls-idle":"")}>
      {edition.samplePreview && (
        <p className="sample-banner" role="status">Showing sample content. Your guests don&rsquo;t see these photos.</p>
      )}
      {custom&&!appearance.masthead ? null : gallery ? (
        <header className="photo-wall-header">
          <h1>{edition.names}</h1>
          {reconnecting && <span role="status">Reconnecting…</span>}
        </header>
      ) : <Masthead edition={edition} reconnecting={reconnecting} />}
      <div className={"screen-body" + (slide || intermission ? " join-slide" : "")+
        (custom&&!slide&&!intermission?" qr-"+appearance.qr:"")}>
        {intermission ? <div className="edition-empty"><h2>We’ll be right back</h2><p>{edition.names}</p></div> : slide ? (
          <div className="edition-empty">
            <h2>{open ? "Share a photo" : "Read our wedding newspaper"}</h2>
            <p>
              {open
                ? "Scan the code, choose a photo and tell us what we missed."
                : "Thank you for sharing the day with us."}
            </p>
          </div>
        ) : !lead ? (
          gallery ? <div className="edition-empty"><h2>{open ? "Share a photo" : "Wedding photos"}</h2><p>Approved photos will appear here.</p></div> : <FirstEdition edition={edition} />
        ) : (
          <Gallery appearance={custom?appearance:undefined} layout={edition.screen_layout} stories={single?[current]:Array.from({length:groupSize},(_,i)=>stories[(index+i)%stories.length])}/>
        )}
        <aside className="screen-rail">
          {(!custom || appearance.qr!=="hidden" || slide || intermission)&&<JoinCode key={path} path={path} open={open} />}
          <div className="project-controls">
            {!intermission && <button onClick={() => setSlide(!slide)}>{slide ? "Show stories" : "Enlarge QR"}</button>}
            {!slide && !intermission && single && stories.length > 1 && (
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
