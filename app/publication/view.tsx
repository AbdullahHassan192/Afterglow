"use client";

import Link from "next/link";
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
  useAnalyticsView("reader_viewed", { ...initial.analytics, actor_role: "reader", surface: "reader",
    mode: analyticsMode(initial.mode === "Demo wedding", initial.mode === "Wedding Edition"),
    approved_count: edition?.stories.length, ui_language: edition?.language }, !screen && !!edition && (initial.analytics?.room_id ?? "reader"));
  if (!edition) return <PaperNotice screen={screen} />;
  const stories = edition.opening ? [...edition.stories, edition.opening] : edition.stories;
  return screen ? (
    <VenueScreen token={token} edition={edition} stories={stories} reconnecting={reconnecting} analytics={initial.analytics} initialGuestStory={initial.stories.length > 0} />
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
      <p>Guest stories will appear here as the editors publish them.</p>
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
  const [photoGallery,setPhotoGallery]=useState(false);
  const [activePhoto,setActivePhoto]=useState<PublishedStory>();
  const [query, setQuery] = useState("");
  const matches = stories.filter((s) =>
    [s.headline, s.caption, s.byline].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [lead, ...support] = matches;
  const invite = example ? <a className="link" href={"/api/sample/"+example}>Open sample PDF</a> :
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
        <div role="group" aria-label="Edition view" className="edition-view-picker">
          <button aria-pressed={!photoGallery} onClick={()=>setPhotoGallery(false)}>{labels.newspaper}</button>
          <button aria-pressed={photoGallery} onClick={()=>{setPhotoGallery(true);setQuery("")}}>{labels.gallery}</button>
        </div>
        {stories.length > 3 && !photoGallery ? (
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
      {photoGallery ? <section aria-label={labels.gallery} className="reader-gallery">
        {stories.filter(story=>story.photo).map(story=><button key={story.id} className="enlarge" onClick={()=>setActivePhoto(story)}>
          <img alt={story.headline} src={story.photo!} loading="lazy"/><span>{story.headline}</span>
        </button>)}
        {!stories.some(story=>story.photo)&&<p>No photos have been published yet.</p>}
        {activePhoto && <dialog className="lightbox" aria-label={activePhoto.headline} ref={element=>{if(element&&!element.open)element.showModal()}} onClose={()=>setActivePhoto(undefined)}>
          <button className="close" aria-label="Close photo" onClick={()=>setActivePhoto(undefined)}>×</button>
          <img src={activePhoto.photo!} alt={activePhoto.headline}/>
        </dialog>}
      </section>:<>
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
      </>}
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
        <span>{open ? "Scan to share a photo" : "Scan to read the newspaper"}</span>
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
  const [lead, ...support] = stories;
  const [held, setHeld] = useState(false);
  const [slide, setSlide] = useState(false);
  const [shown, setShown] = useState(lead?.id);
  const [group, setGroup] = useState(0);
  const lastStep=useRef(edition.screen_step??0);
  const lastScene=useRef(edition.screen_scene);
  const single = rotatesOne(edition.screen_layout);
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
  const groupSize = gallery ? 2 : 3;
  const total = Math.max(1, Math.ceil(support.length / groupSize));
  const start = ((group % total + total) % total) * groupSize;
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
    if (single) {
      setShown(previous=>{
        const i=Math.max(0,stories.findIndex(story=>story.id===previous));
        return stories[((i+delta)%stories.length+stories.length)%stories.length].id;
      });
    } else setGroup(current=>current+delta);
  },[edition.screen_step,single,stories]);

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
    }, interval);
    return () => clearTimeout(timer);
  }, [single, paused, index, group, total, stories.length, lead?.id,interval]);

  const screen = useRef<HTMLElement>(null);
  const [screenSession] = useState(newId);
  const [iframe, setIframe] = useState<boolean>();
  const measurementAllowed = useAnalyticsAllowed();
  const screenAnalytics = { ...analytics, actor_role: "display", surface: "screen", screen_session_id: screenSession,
    mode: analyticsMode(edition.mode === "Demo wedding", edition.mode === "Wedding Edition"), iframe_preview: iframe, layout: edition.screen_layout } as const;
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
  }, [measurementAllowed, iframe, shown, group, slide, intermission, edition]);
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
      {gallery ? (
        <header className="photo-wall-header">
          <h1>{edition.names}</h1>
          {reconnecting && <span role="status">Reconnecting…</span>}
        </header>
      ) : <Masthead edition={edition} reconnecting={reconnecting} />}
      <div className={"screen-body" + (slide || intermission ? " join-slide" : "")}>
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
          gallery ? <div className="edition-empty"><h2>{open ? "Share a photo" : "Wedding photo wall"}</h2><p>Approved photos will appear here.</p></div> : <FirstEdition edition={edition} />
        ) : gallery ? (
          <div className="photo-wall">
            {[lead, ...support.slice(start, start + groupSize)].map(story => <StoryArticle key={story.id} story={story} />)}
          </div>
        ) : single ? (
          <StoryArticle key={current.id} story={current} />
        ) : (
          <div className={"screen-broadsheet" + (support.length ? " has-support" : "")}>
            <StoryArticle key={lead.id} story={lead} />
            {support.length > 0 && (
              <section className="screen-support" aria-label="More stories">
                {support.slice(start, start + groupSize).map((story) => (
                  <StoryArticle key={story.id} story={story} supporting />
                ))}
              </section>
            )}
          </div>
        )}
        <aside className="screen-rail">
          <JoinCode key={path} path={path} open={open} />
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
