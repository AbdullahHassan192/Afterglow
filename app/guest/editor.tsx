"use client";

import {defaultGuest} from "./presentation";
import {words,languageLabels,type Language} from "./languages";
import {fitCombinedUpload} from "./photo-adjustment";
import {PhotoCropper,renderView,type PhotoView} from "./cropper";
import Image from "next/image";
import Link from "next/link";
import { Brand } from "../brand";
import { del, get, set } from "idb-keyval";
import { useEffect, useRef, useState } from "react";
import { analyticsHeaders, track, useAnalyticsView } from "../analytics/browser";
import { analyticsMode, type AnalyticsContext, type GuestEntrySource } from "../analytics/events";
import { imagePath, type Story } from "../editions";
import { preparePhoto } from "../studio/wedding";
import { newId, readerPath, sampleEdition, storyTextLimits, type GuestPage } from "./shared";
import {GuestGame} from "./game";
import { GuestMessage } from "./message";
import { Select } from "../ui/select";

type PhotoSource = "camera" | "library" | "sample";

type Draft = {
  requestId: string;
  analyticsAttemptId?: string;
  photoSource?: PhotoSource;
  // The framed photo that is sent, cropped to the newspaper's frame.
  photo?: Blob;
  // The whole photo the guest picked, kept so they can reframe it and the couple can download it.
  sourcePhoto?:Blob;
  view?: PhotoView;
  // Drafts saved before framing kept the whole photo and a crop position instead.
  crop: number;
  quarterTurns?:number;
  zoom?:number;
  headline: string;
  caption: string;
  byline: string;
  sent: boolean;
  uncertain?: boolean;
  submittedHeadline?: string;
};

// A photo the guest is framing. It joins the draft once they choose Use photo.
type Pending = { source: Blob; photoSource: PhotoSource; view?: PhotoView; story?: Story };

type Screen = "start" | "note" | "game";

const defaultHeadline = "A wedding through my eyes";
const nameKey = "afterglow:guest-name";
const languageKey = "afterglow:guest-language";

function savedName() {
  try { return localStorage.getItem(nameKey) ?? ""; } catch { return ""; }
}

function draftTitle(draft?: Draft) {
  const title = draft?.submittedHeadline || draft?.headline.trim();
  // Older drafts with a receipt or an uncertain delivery used the original fallback title.
  const fromCaption = !draft?.sent && !draft?.uncertain && draft?.caption.trim().slice(0, storyTextLimits.headline).trimEnd();
  return title || fromCaption || defaultHeadline;
}

function newDraft(): Draft {
  return { requestId: newId(), analyticsAttemptId: newId(), crop: 50, headline: "", caption: "", byline: savedName(), sent: false };
}

export default function GuestEditor({
  wedding,
  token,
  entrySource,
}: {
  wedding: GuestPage;
  token: string;
  entrySource?: GuestEntrySource;
}) {
  const key = "afterglow:guest:" + token;
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState<"photo" | "send">();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [storageNotice, setStorageNotice] = useState("");
  const [pending, setPending] = useState<Pending>();
  const [screen, setScreen] = useState<Screen>("start");

  const [language,setLanguage]=useState<Language>(wedding.language??"en");
  const labels=words(language);
  const receipt = {
    en:["Send photo","Photo sent","Thanks for sharing a photo with us."],
    es:["Enviar foto","Foto enviada","Gracias por compartir una foto con nosotros."],
    it:["Invia foto","Foto inviata","Grazie per aver condiviso una foto con noi."],
    ur:["تصویر بھیجیں","تصویر بھیج دی گئی","ہمارے ساتھ تصویر شیئر کرنے کا شکریہ۔"],
  }[language];
  const [suggested,setSuggested]=useState("");
  const [writing,setWriting]=useState(false);
  // Writes a short caption from the guest's headline. The photo never leaves the phone for this.
  async function suggest(){
    const title=draft?.headline.trim();
    if(!title||title.length<8)return;
    setWriting(true);
    setSuggested("");
    try {
      const result=await fetch("/api/headline",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,headline:title,kind:"caption"})});
      const data=await result.json();
      setSuggested(data.caption||"");
      if(!data.caption)setError("Couldn’t suggest a caption right now. Write your own, or send it without one.");
    }catch{setError("Couldn’t suggest a caption right now. Write your own, or send it without one.");}
    finally{setWriting(false);}
  }
  const headline = draftTitle(draft);
  const sample = wedding.sample ? sampleEdition(wedding.sample) : null;

  const [appearance,setAppearance]=useState({...defaultGuest,...wedding.appearance});
  const [game,setGame]=useState(wedding.game);
  const [welcome,setWelcome]=useState(wedding.note);
  const [opening,setOpening]=useState(wedding.opening);
  const [shared,setShared]=useState(wedding.shared);
  const [notesOpen,setNotesOpen]=useState(wedding.notesOpen);
  const [availability, setAvailability] = useState<string>(wedding.availability);
  const [reader, setReader] = useState(wedding.readerToken);
  const [storyId, setStoryId] = useState("");
  const [restoredReceipt, setRestoredReceipt] = useState(false);
  const [retried, setRetried] = useState(false);
  const submitAttempts = useRef(0);
  const startTime = useRef<number>(0);
  const top = useRef<HTMLDivElement>(null);
  const historyKey = key + ":saved";
  const locked = !!busy || !!draft?.uncertain;
  const joinState = availability === "open" || availability === "paused" || availability === "full" || availability === "expired" ? availability : "unavailable";
  const eventContext = {
    ...wedding.analytics,
    actor_role: "guest",
    surface: "guest_compose",
    mode: analyticsMode(wedding.sample, wedding.live),
    entry_source: entrySource,
    attempt_id: draft?.analyticsAttemptId,
    ui_language: language,
    onboarding_version: "guest_photo_v2",
  } satisfies AnalyticsContext;
  const elapsed = () => Math.max(0, Math.round(performance.now() - startTime.current));
  const attempt = draft?.analyticsAttemptId;
  useAnalyticsView("guest_join_viewed", { ...eventContext, join_state: joinState }, (wedding.analytics?.room_id ?? "join"));
  useAnalyticsView("guest_composer_ready", { ...eventContext, submission_available: availability === "open", duration_ms: elapsed() }, !!draft && (attempt ?? "composer"));
  useAnalyticsView("guest_submission_blocked_viewed", { ...eventContext, join_state: joinState }, availability !== "open" && joinState);
  useAnalyticsView("guest_receipt_viewed", { ...eventContext, is_restored: restoredReceipt, is_retry: retried }, !!draft?.sent && (attempt ?? "receipt"));
  function focusTop() {
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }

  // A guest's own choice wins, then their phone's language, then the couple's.
  useEffect(() => {
    let chosen: string | null = null;
    try { chosen = localStorage.getItem(languageKey); } catch {}
    const phone = navigator.language?.slice(0, 2);
    const next = [chosen, phone].find((value): value is Language => !!value && value in languageLabels);
    if (next) setLanguage(next);
  }, []);

  useEffect(() => {
    startTime.current = performance.now();
    let active = true;
    async function open() {
      const saved = await get<Draft>(key);
      if(saved?.sent && saved.photo){delete saved.photo;delete saved.sourcePhoto;await set(key,saved)}
      void del(historyKey).catch(() => {});
      if (active) {
        setDraft(saved ? { ...saved, analyticsAttemptId: saved.analyticsAttemptId ?? newId() } : newDraft());
        setRestoredReceipt(!!saved?.sent);
      }
    }
    void open().catch(() => {
      if (active) {
        setDraft(newDraft());
        setStorageNotice("Keep this tab open. Your photo may not survive a refresh.");
      }
    });
    return () => {
      active = false;
    };
  }, [key, historyKey]);

  useEffect(() => {
    if (!draft) return;
    let active = true;
    let checking = false;
    async function refresh() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const response = await fetch("/api/join/" + token, {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
          headers: draft?.sent ? { "X-Receipt": draft.requestId } : {},
        });
        if (response.status === 404 && active) setAvailability("expired");
        if (!response.ok) return;
        const page = await response.json();
        if (active) {
          setAvailability(page.availability);setGame(page.game);
          setAppearance({...defaultGuest,...page.appearance});setWelcome(page.note);setOpening(page.opening);setNotesOpen(page.notesOpen);
          setReader(page.readerToken);
          if (page.shared) setShared(page.shared);
          setStoryId(page.storyId ?? "");
        }
      } catch {
        /* Keep the draft available offline. */
      } finally {
        checking = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, draft?.sent, draft?.requestId]);

  useEffect(() => {
    setPreview("");
    if (!draft?.photo) return;
    const src = URL.createObjectURL(draft.photo);
    const img = new window.Image();
    img.src = src;
    let active = true;
    img.decode()
      .then(() => {
        if (active) setPreview(src);
      })
      .catch(() => {
        if (active) setError("Couldn't open this photo. Try another one.");
      });
    return () => {
      active = false;
      URL.revokeObjectURL(src);
    };
  }, [draft?.photo]);

  async function store(next: Draft) {
    setDraft(next);
    try {
      await set(key, next);
    } catch {
      setStorageNotice("Keep this tab open. This browser can't restore your draft after a refresh.");
    }
  }
  function change(patch: Partial<Draft>) {
    if (draft) void store({ ...draft, ...patch });
  }
  async function choosePhoto(source: File | Story, photoSource: PhotoSource) {
    if (!draft) return;
    setError("");
    setBusy("photo");
    const chosenAt = performance.now();
    try {
      if (source instanceof File) {
        setPending({ source: await preparePhoto(source), photoSource });
      } else {
        const result = await fetch(imagePath(source.photo));
        if (!result.ok) throw new Error("Choose another photo.");
        setPending({ source: await result.blob(), photoSource, story: source });
      }
      track("guest_photo_ready", { ...eventContext, photo_source: photoSource, duration_ms: Math.round(performance.now() - chosenAt), is_replacement: !!draft.photo });
    } catch (e) {
      track("guest_photo_failed", { ...eventContext, photo_source: photoSource, error_code: "decode_failed" });
      setError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  async function frame(view: PhotoView) {
    if (!draft || !pending) return;
    const { source, photoSource, story } = pending;
    setPending(undefined);
    setBusy("photo");
    setError("");
    try {
      const photo = await renderView(source, view);
      const text = story ? { headline: "", caption: story.headline, byline: story.by } : {};
      await store({ ...draft, ...text, photo, sourcePhoto: source, view, photoSource, crop: 50, quarterTurns: undefined, zoom: undefined });
      focusTop();
    } catch (e) {
      setError((e as Error).message || "Couldn’t frame this photo. Try again.");
    } finally {
      setBusy(undefined);
    }
  }
  function reframe() {
    if (!draft?.photo || locked) return;
    setPending({ source: draft.sourcePhoto ?? draft.photo, photoSource: draft.photoSource ?? "library", view: draft.view });
  }
  async function send() {
    if (!draft?.photo || !preview || busy || draft.sent) return;
    setBusy("send");
    setError("");
    const attemptNumber = ++submitAttempts.current;
    const isRetry = !!draft.uncertain || attemptNumber > 1;
    setRetried(isRetry);
    track("guest_submit_clicked", { ...eventContext, is_retry: isRetry, attempt_number: attemptNumber, has_byline: !!draft.byline.trim() });
    try { if (draft.byline.trim()) localStorage.setItem(nameKey, draft.byline.trim()); } catch {}
    // Preserve the exact submitted version across an ambiguous network failure.
    await store({ ...draft, uncertain: true, submittedHeadline: headline });
    const form = new FormData();
    form.set("requestId", draft.requestId);
    form.set("photo", draft.photo, "guest-photo");
    form.set("headline", headline);
    form.set("caption", draft.caption);
    form.set("byline", draft.byline);
    form.set("crop", String(draft.view ? 50 : draft.crop));
    try {
      if(draft.sourcePhoto && draft.sourcePhoto !== draft.photo){
        const source=await fitCombinedUpload(draft.sourcePhoto,draft.photo.size);
        form.set("sourcePhoto",source,"original-composition");
      }
      const response = await fetch("/api/join/" + token, {
        method: "POST",
        headers: analyticsHeaders(eventContext, attempt),
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) {
        track("guest_submit_failed", { ...eventContext, attempt_number: attemptNumber, failure_origin: "server", outcome_known: response.status < 500,
          error_code: response.status === 404 ? "expired" : response.status === 409 ? (result.error?.includes("paused") ? "paused" : "full") : response.status >= 500 ? "unavailable" : "invalid" });
        if (response.status < 500) change({ uncertain: false, submittedHeadline: undefined });
        if (response.status === 409) setAvailability(result.error?.includes("paused") ? "paused" : "full");
        if (response.status === 404) setAvailability("expired");
        setError(result.error || "Couldn't send your photo or note. Try again.");
        return;
      }
      await store({ ...draft, photo: undefined, sourcePhoto: undefined, sent: true, uncertain: false, submittedHeadline: headline });
      focusTop();
    } catch {
      track("guest_submit_failed", { ...eventContext, attempt_number: attemptNumber, failure_origin: "transport", outcome_known: false, error_code: navigator.onLine ? "network" : "offline" });
      setError("We couldn't confirm delivery. Send it again when you're back online.");
    } finally {
      setBusy(undefined);
    }
  }
  async function another() {
    if (!draft) return;
    const next = newDraft();
    try {
      await set(key, next);
    } catch {
      setError("Couldn't start another photo. Try again.");
      return;
    }
    setStoryId("");
    startTime.current = performance.now();
    submitAttempts.current = 0;
    setRestoredReceipt(false);
    setRetried(false);
    setError("");
    setScreen("start");
    setDraft(next);
    focusTop();
  }
  function open(next: Screen) {
    setScreen(next);
    setError("");
    focusTop();
  }
  const closed =
    availability === "paused"
      ? labels.paused
      : availability === "full"
        ? labels.full
        : availability === "expired"
          ? "This guest link has expired."
          : "";
  // No capture attribute: phones then offer the camera and the photo library together.
  const picker = (label: string, className: string) => (
    <label className={className}>
      {label}
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={locked}
        onClick={() => track("guest_photo_picker_opened", { ...eventContext, photo_source: "library" })}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choosePhoto(file, "library");
        }}
      />
    </label>
  );
  const readLink = availability !== "expired" && (
    <Link className="link" href={readerPath(reader) + (storyId ? "#story-" + storyId : "")} onClick={() => track("guest_reader_clicked", { ...eventContext, placement: draft?.sent ? "receipt" : "guest" })}>
      {labels.read}
    </Link>
  );
  const canNote = availability !== "expired" && (notesOpen ?? !closed);
  const canPlay = !!game?.questions.length && availability !== "paused" && availability !== "expired";
  const composing = !!draft?.photo && !draft.sent;
  const page = draft?.sent ? "sent" : composing ? "details" : screen;
  const back = (
    <button type="button" className="link guest-back" onClick={() => open("start")}>
      <span aria-hidden="true">‹ </span>{labels.back}
    </button>
  );

  return (
    <div ref={top} lang={language} dir={language==="ur"?"rtl":"ltr"} className={"guest-shell guest-theme guest-theme-"+appearance.theme+" guest-page-"+page} style={{"--guest-accent":appearance.accent} as React.CSSProperties}>
      <header className="guest-top">
        <Brand />
        <span className="guest-mode">{sample ? "Example" : wedding.live ? "Live" : "Rehearsal"}</span>
      </header>
      {page === "start" || page === "sent" ? (
        <section className="guest-heading">
          <h1>{wedding.publication}</h1><strong>{wedding.names}</strong>
          {appearance.showDate&&wedding.date&&<p>{wedding.date}</p>}
        </section>
      ) : (
        <p className="guest-names">{wedding.names}</p>
      )}
      {page === "start" && appearance.showCover&&wedding.hasCover&&<img className="guest-banner" alt="" src={"/api/paper/"+reader+"/photo/opening"}/>}
      {closed && !draft?.sent && page === "start" && (
        <p className="closed-note" role="status">
          {availability==="full" && notesOpen ? "This rehearsal has reached its photo limit. You can still leave a note." : closed}
        </p>
      )}
      {!draft ? (
        <p role="status" className="guest-flow">Opening your photos…</p>
      ) : (
        <div className="guest-flow">
          {page === "sent" && (
            <>
              <div className="guest-receipt" role="status">
                <h2>{receipt[1]}</h2>
                <p>{appearance.thanks || receipt[2]}</p>
              </div>
              <div className="guest-actions">
                {!closed && <button className="btn" onClick={another}>{labels.another}</button>}
                {canNote && <button type="button" className="btn secondary" onClick={() => { void another().then(() => open("note")); }}>{labels.leaveMessage}</button>}
              </div>
              {readLink}
            </>
          )}

          {page === "start" && (
            <>
              <blockquote>{welcome || labels.welcome.replace("{names}", wedding.names)}</blockquote>
              {(!closed || draft.uncertain) && (
                <div className="guest-actions">
                  {picker(labels.addPhoto, "btn guest-add-photo")}
                </div>
              )}
              {(canNote || canPlay) && (
                <div className="guest-actions guest-more">
                  {canNote && <button type="button" className="btn secondary" onClick={() => open("note")}>{labels.leaveMessage}</button>}
                  {canPlay && <button type="button" className="btn secondary" onClick={() => open("game")}>{labels.playGame}</button>}
                </div>
              )}
              {opening && <details className="guest-message"><summary>{labels.story}</summary><p>{opening}</p></details>}
              {!!shared?.count && (
                <a className="guest-shared" href={"/paper/" + reader}>
                  <span className="guest-shared-photos" aria-hidden="true">
                    {shared.photos.map((item) => <img key={item.id} src={item.photo} alt="" />)}
                  </span>
                  {labels.shared.replace("{count}", String(shared.count))}
                </a>
              )}
              {sample && !closed && (
                <div className="guest-samples">
                  <p>Or try one of these photos</p>
                  {sample.stories.map((story) => (
                    <button key={story.photo} disabled={locked} onClick={() => {
                      track("guest_photo_picker_opened", { ...eventContext, photo_source: "sample" });
                      void choosePhoto(story, "sample");
                    }}>
                      <Image src={imagePath(story.photo)} alt="" height={53} width={65} unoptimized />
                      {story.headline}
                    </button>
                  ))}
                </div>
              )}
              {readLink}
            </>
          )}

          {page === "note" && (
            <>
              {back}
              <GuestMessage token={token} open={canNote} language={language} defaultName={savedName()} />
            </>
          )}

          {page === "game" && game && (
            <>
              {back}
              <GuestGame token={token} game={game} />
            </>
          )}

          {page === "details" && (
            <>
              <h2>{appearance.photoTitle||labels.make}</h2>
              <figure className="guest-thumb">
                {preview ? <img src={preview} alt="Your photo, as it will be printed" /> : <span className="guest-thumb-loading" />}
                <button type="button" className="guest-thumb-edit" disabled={locked} onClick={reframe}>{labels.editPhoto}</button>
              </figure>
              {picker(labels.changePhoto, "link guest-change-photo")}
              <fieldset disabled={locked} className="guest-fields">
                <label>
                  {labels.headline} <small>({labels.optional})</small>
                  <input
                    value={draft.headline}
                    maxLength={storyTextLimits.headline}
                    placeholder={defaultHeadline}
                    onChange={(e) => change({ headline: e.target.value })}
                  />
                </label>
                <div className="guest-headline">
                  <label>
                    {labels.caption} <small>({labels.optional})</small>
                    <textarea
                      rows={2}
                      maxLength={storyTextLimits.caption}
                      placeholder={labels.captionHint}
                      value={draft.caption}
                      onChange={(e) => change({ caption: e.target.value })}
                    />
                  </label>
                  {draft.headline.trim().length >= 8 && !draft.caption.trim() && (
                    <div className="headline-suggestion">
                      <button type="button" className="link" disabled={writing} onClick={suggest}>
                        {writing ? "Writing…" : "Suggest a caption from my headline"}
                      </button>
                      {suggested && <button type="button" className="link" onClick={() => { change({ caption: suggested }); setSuggested(""); }}>
                        Use “{suggested}”
                      </button>}
                    </div>
                  )}
                </div>
                <label>
                  {labels.yourName} <small>({labels.optional})</small>
                  <input maxLength={storyTextLimits.byline} value={draft.byline} autoComplete="name"
                    onChange={(e) => change({ byline: e.target.value })} />
                </label>
              </fieldset>
              {(!closed || draft.uncertain) && (
                <div className="guest-send">
                  <button className="btn" disabled={!preview || !!busy} onClick={() => {
                    if (!draft.uncertain) {
                      track("guest_writing_completed", { ...eventContext, has_byline: !!draft.byline.trim(), headline_source: draft.headline.trim() || draft.caption.trim() ? "edited" : "default" }, { once: attempt ?? "writing" });
                    }
                    void send();
                  }}>
                    {busy === "send" ? "Sending…" : draft.uncertain ? "Retry delivery" : receipt[0]}
                  </button>
                </div>
              )}
            </>
          )}

          {busy === "photo" && <p role="status">Opening photo…</p>}
          {error && <p role="alert">{error}</p>}
          {storageNotice && <p role="status">{storageNotice}</p>}
        </div>
      )}
      {pending && (
        <PhotoCropper
          source={pending.source}
          initial={pending.view}
          labels={{ title: labels.cropTitle, hint: labels.cropHint, cancel: labels.cancel, use: labels.usePhoto, rotate: labels.rotate, zoom: labels.zoom, reset: labels.reset }}
          onCancel={() => setPending(undefined)}
          onDone={(view) => void frame(view)}
        />
      )}
      <footer className="guest-page-links">
        <Link className="link" href="/privacy">Privacy</Link>
        <Link className="link" href="/help">Help</Link>
        <label className="guest-language"><span className="sr-only">Language</span><Select value={language} onChange={e=>{
          const next = e.target.value as Language;
          track("guest_language_changed", { ...eventContext, previous_language: language, ui_language: next });
          try { localStorage.setItem(languageKey, next); } catch {}
          setLanguage(next);
        }}>
          {Object.entries(languageLabels).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </Select></label>
      </footer>
    </div>
  );
}
