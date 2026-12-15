"use client";

import {defaultGuest} from "./presentation";
import {words,languageLabels,type Language} from "./languages";
import {adjustPhoto,fitCombinedUpload} from "./photo-adjustment";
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
import { Range } from "../ui/controls";

type Draft = {
  requestId: string;
  analyticsAttemptId?: string;
  photoSource?: "camera" | "library" | "sample";
  photo?: Blob;
  sourcePhoto?:Blob;
  quarterTurns?:number;
  zoom?:number;
  crop: number;
  headline: string;
  caption: string;
  byline: string;
  sent: boolean;
  uncertain?: boolean;
  submittedHeadline?: string;
};

const defaultHeadline = "A wedding through my eyes";

function draftTitle(draft?: Draft) {
  const title = draft?.submittedHeadline || draft?.headline.trim();
  // Older drafts with a receipt or an uncertain delivery used the original fallback title.
  const fromCaption = !draft?.sent && !draft?.uncertain && draft?.caption.trim().slice(0, storyTextLimits.headline).trimEnd();
  return title || fromCaption || defaultHeadline;
}

function newDraft(): Draft {
  return { requestId: newId(), analyticsAttemptId: newId(), crop: 50, headline: "", caption: "", byline: "", sent: false };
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
  const key = "guestpaper:guest:" + token;
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState<"photo" | "send">();
  const [error, setError] = useState("");
  const [image, setImage] = useState<HTMLImageElement>();
  const [storageNotice, setStorageNotice] = useState("");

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
  async function suggest(){
    const caption=draft?.caption.trim();
    if(!caption||caption.length<8)return;
    setWriting(true);
    setSuggested("");
    try {
      const result=await fetch("/api/headline",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,caption})});
      const data=await result.json();
      setSuggested(data.headline||caption.replace(/[.!?]\s*$/,"").split(/(?<=[.!?])\s+/u)[0].split(/\s+/u).slice(0,10).join(" ").slice(0,72));
    }catch{setSuggested(caption.slice(0,72));}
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
  const photoOptions = useRef<HTMLDetailsElement>(null);
  const drag = useRef<{ axis: "clientX" | "clientY"; start: number; crop: number; distance: number }>(null);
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
    onboarding_version: "guest_photo_v1",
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
    setImage(undefined);
    if (!draft?.photo) return;
    const src = URL.createObjectURL(draft.photo);
    const img = new window.Image();
    img.src = src;
    let active = true;
    img.decode()
      .then(() => {
        if (active) setImage(img);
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
  async function transformPhoto(turns:number,zoom:number){
    if(!draft?.photo||locked)return;
    const source=draft.sourcePhoto??draft.photo;
    setBusy("photo");
    setError("");
    try{
      const photo=turns===0&&zoom===1?source:await adjustPhoto(source,turns,zoom);
      change({photo,sourcePhoto:source,quarterTurns:turns,zoom});
    }catch{setError("Couldn’t adjust this photo. Try again.");}
    finally{setBusy(undefined);}
  }
  async function choosePhoto(source: File | Story, photoSource: "camera" | "library" | "sample") {
    if (!draft) return;
    setError("");
    setBusy("photo");
    const chosenAt = performance.now();
    try {
      if (source instanceof File) {
        const photo = await preparePhoto(source);
        change({
          photo,photoSource,sourcePhoto:undefined,quarterTurns:0,zoom:1,
          crop: 50,
        });
      } else {
        const result = await fetch(imagePath(source.photo));
        if (!result.ok) throw new Error("Choose another photo.");
        change({
          photo: await result.blob(),photoSource,sourcePhoto:undefined,quarterTurns:0,zoom:1,
          crop: source.y,
          headline: "",
          caption: source.headline,
          byline: source.by,
        });
      }
      track("guest_photo_ready", { ...eventContext, photo_source: photoSource, duration_ms: Math.round(performance.now() - chosenAt), is_replacement: !!draft.photo });
    } catch (e) {
      track("guest_photo_failed", { ...eventContext, photo_source: photoSource, error_code: "decode_failed" });
      setError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  async function send() {
    if (!draft?.photo || !image || busy || draft.sent) return;
    setBusy("send");
    setError("");
    const attemptNumber = ++submitAttempts.current;
    const isRetry = !!draft.uncertain || attemptNumber > 1;
    setRetried(isRetry);
    track("guest_submit_clicked", { ...eventContext, is_retry: isRetry, attempt_number: attemptNumber, has_byline: !!draft.byline.trim() });
    // Preserve the exact submitted version across an ambiguous network failure.
    await store({ ...draft, uncertain: true, submittedHeadline: headline });
    const form = new FormData();
    form.set("requestId", draft.requestId);
    form.set("photo", draft.photo, "guest-photo");
    form.set("headline", headline);
    form.set("caption", draft.caption);
    form.set("byline", draft.byline);
    form.set("crop", String(draft.crop));
    try {
      if(draft.sourcePhoto && (draft.quarterTurns||draft.zoom!==1)){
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
    setDraft(next);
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
  const picker = (label: string, capture?: "environment") => (
    <label className={"btn guest-picker" + (capture ? " camera-picker" : "")}>
      {label}
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture={capture}
        disabled={locked}
        onClick={() => track("guest_photo_picker_opened", { ...eventContext, photo_source: capture ? "camera" : "library" })}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choosePhoto(file, capture ? "camera" : "library");
        }}
      />
    </label>
  );
  const readLink = availability !== "expired" && (
    <Link className="link" href={readerPath(reader) + (storyId ? "#story-" + storyId : "")} onClick={() => track("guest_reader_clicked", { ...eventContext, placement: draft?.sent ? "receipt" : "guest" })}>
      {labels.read}
    </Link>
  );

  return (
    <div ref={top} lang={language} dir={language==="ur"?"rtl":"ltr"} className={"guest-shell guest-theme guest-theme-"+appearance.theme} style={{"--guest-accent":appearance.accent} as React.CSSProperties}>
      <header className="guest-top">
        <Brand />
        <div className="guest-top-end">
          <span>{sample ? "Example" : wedding.live ? "Live" : "Rehearsal"}</span>
          <label className="guest-language"><span className="sr-only">Guest language</span><Select value={language} onChange={e=>{
            const next = e.target.value as Language;
            track("guest_language_changed", { ...eventContext, previous_language: language, ui_language: next });
            setLanguage(next);
          }}>
            {Object.entries(languageLabels).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </Select></label>
        </div>
      </header>
      <section className="guest-heading">
        <h1>{wedding.publication}</h1><strong>{wedding.names}</strong>
        {appearance.showDate&&wedding.date&&<p>{wedding.date}</p>}
      </section>
      {appearance.showCover&&wedding.hasCover&&<img className="guest-banner" alt="" src={"/api/paper/"+reader+"/photo/opening"}/>}
      {closed && !draft?.sent && (
        <p className="closed-note" role="status">
          {availability==="full" && notesOpen ? "This rehearsal has reached its photo limit. You can still leave a note." : closed}
        </p>
      )}
      {!draft ? (
        <p role="status">Opening your photos…</p>
      ) : (
        <div className={"guest-editor" + (draft.photo && (!draft.sent) ? " has-photo" : "")}>
          {draft.photo && (!draft.sent) && (
            <div className="guest-story-preview">
              {(
                image && (
                  <>
                    <img
                      src={image.src}
                      alt="Your selected wedding photo"
                      draggable={false}
                      style={{ objectPosition: draft.crop + "% " + draft.crop + "%" }}
                      onPointerDown={(e) => {
                        if (locked || !photoOptions.current?.open) return;
                        const el = e.currentTarget;
                        const scale = Math.max(el.width / image.width, el.height / image.height);
                        const vertical = image.height * scale > el.height + 1;
                        const axis = vertical ? "clientY" : "clientX";
                        drag.current = {
                          axis,
                          start: e[axis],
                          crop: draft.crop,
                          distance: Math.max(
                            1,
                            vertical ? image.height * scale - el.height : image.width * scale - el.width,
                          ),
                        };
                        el.setPointerCapture(e.pointerId);
                      }}
                      onLostPointerCapture={() => {
                        drag.current = null;
                      }}
                      onPointerMove={(e) => {
                        const d = drag.current;
                        if (d && !locked)
                          change({
                            crop: Math.round(
                              Math.min(100, Math.max(0, d.crop - ((e[d.axis] - d.start) * 100) / d.distance)),
                            ),
                          });
                      }}
                    />
                    <details className="guest-photo-options" ref={photoOptions}>
                      <summary>{labels.adjustPhoto}</summary>
                      <fieldset disabled={locked}>
                        <div className="crop">
                          <label htmlFor="guest-crop">Move photo</label>
                          <Range id="guest-crop" min={0} max={100} value={draft.crop}
                            onChange={(e) => change({ crop: +e.target.value })} />
                          <button type="button" className="link" onClick={() => change({ crop: 50 })}>Reset</button>
                        </div>
                        <div className="crop-extras">
                          <button className="link" onClick={() => transformPhoto(((draft.quarterTurns ?? 0) + 1) % 4, draft.zoom ?? 1)}>
                            Rotate 90°
                          </button>
                          <label>
                            Zoom
                            <Select value={draft.zoom ?? 1} onChange={(e) => transformPhoto(draft.quarterTurns ?? 0, +e.target.value)}>
                              {[1, 1.25, 1.5, 1.75, 2].map((value) => <option key={value} value={value}>{value}×</option>)}
                            </Select>
                          </label>
                          <button className="link" disabled={!draft.quarterTurns && (!draft.zoom || draft.zoom === 1)}
                            onClick={() => transformPhoto(0, 1)}>Reset adjustments</button>
                        </div>
                      </fieldset>
                    </details>
                  </>
                )
              )}
            </div>
          )}
          <div className="guest-controls">
            {!draft.photo && !draft.sent && <blockquote>{welcome || labels.welcome.replace("{names}", wedding.names)}</blockquote>}
            {!draft.photo && !draft.sent && opening && <details className="guest-message"><summary>Read our story</summary><p>{opening}</p></details>}
            {draft.sent ? (
              <>
                <div className="guest-receipt" role="status">
                  <h2>{receipt[1]}</h2>
                  <p>{appearance.thanks || receipt[2]}</p>
                </div>
                {readLink}
                <button hidden={!!closed} className="btn" onClick={another}>
                  {labels.another}
                </button>
              </>
            ) : closed && !draft.uncertain ? readLink : !draft.photo ? (
              <>
                <div className="guest-intro">
                  <h2>{appearance.photoTitle||labels.make}</h2>
                </div>
                <div className="guest-pickers">
                  {picker(labels.camera, "environment")}
                  {picker(labels.choose)}
                </div>
                <small>JPEG, PNG or WebP up to 15 MB</small>
                {!!shared?.count && (
                  <a className="guest-shared" href={"/paper/" + reader}>
                    <span className="guest-shared-photos" aria-hidden="true">
                      {shared.photos.map((item) => <img key={item.id} src={item.photo} alt="" />)}
                    </span>
                    {labels.shared.replace("{count}", String(shared.count))}
                  </a>
                )}
                {sample && (
                  <div className="guest-samples">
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
            ) : (
              <>
                <h2>{appearance.photoTitle||labels.make}</h2>
                <fieldset disabled={locked} className="guest-fields">
                    <label>
                      {labels.headline} <small>{labels.optional}</small>
                      <input
                        value={draft.headline}
                        maxLength={storyTextLimits.headline}
                        placeholder={headline}
                        onChange={(e) => change({ headline: e.target.value })}
                      />
                    </label>

                  <label>
                    {labels.caption} <small>{labels.optional}</small>
                    <textarea
                      rows={2}
                      maxLength={storyTextLimits.caption}
                      placeholder={labels.captionHint}
                      value={draft.caption}
                      onChange={(e) => change({ caption: e.target.value })}
                    />
                  </label>
                  <div className="guest-fields">
                    <label>
                      {labels.byline} <small>{labels.optional}</small>
                      <input maxLength={storyTextLimits.byline} value={draft.byline}
                        onChange={(e) => change({ byline: e.target.value })} />
                    </label>
                    {!!draft.caption.trim() && <div className="headline-suggestion">
                      <button type="button" className="link" disabled={writing || draft.caption.trim().length < 8} onClick={suggest}>
                        {writing ? "Writing…" : "Suggest a headline"}
                      </button>
                      <small>Uses your caption. The photo stays on your device.</small>
                      {suggested && <button type="button" className="link" onClick={() => { change({ headline: suggested }); setSuggested(""); }}>
                        Use “{suggested}”
                      </button>}
                    </div>}
                  </div>
                </fieldset>
                {(!closed || draft.uncertain) && (
                  <>
                    {draft.uncertain&&<p className="guest-status">Retry to confirm delivery. This will send only one copy.</p>}
                    <button className="btn" disabled={!image || !!busy} onClick={() => {
                      if (!draft.uncertain) {
                        track("guest_writing_completed", { ...eventContext, has_byline: !!draft.byline.trim(), headline_source: draft.headline.trim() || draft.caption.trim() ? "edited" : "default" }, { once: attempt ?? "writing" });
                      }
                      void send();
                    }}>
                      {busy === "send" ? "Sending…" : draft.uncertain ? "Retry delivery" : receipt[0]}
                    </button>
                  </>
                )}
                <div className="guest-pickers replace-photo">{picker("Change photo")}</div>
              </>
            )}
            <GuestMessage token={token} open={availability!=="expired" && (notesOpen ?? !closed)} language={language} />
            {game?.questions.length&&availability!=="paused"&&availability!=="expired"?<GuestGame token={token} game={game}/>:null}
            {busy === "photo" && <p role="status">Opening photo…</p>}
            {error && <p role="alert">{error}</p>}
            {storageNotice && <p role="status">{storageNotice}</p>}
          </div>
        </div>
      )}
      <footer className="guest-page-links">
        <Link className="link" href="/privacy">Privacy</Link>
        <Link className="link" href="/help">Help</Link>
      </footer>
    </div>
  );
}