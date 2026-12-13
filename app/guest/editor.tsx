"use client";

import {words,languageLabels,type Language} from "./languages";
import {adjustPhoto,fitCombinedUpload} from "./photo-adjustment";
import Image from "next/image";
import Link from "next/link";
import { del, get, set, setMany } from "idb-keyval";
import { useEffect, useRef, useState } from "react";
import { downloadCover, loadType, paintCover } from "../cover";
import { analyticsHeaders, track, useAnalyticsView } from "../analytics/browser";
import { analyticsMode, type AnalyticsContext, type GuestEntrySource } from "../analytics/events";
import { imagePath, type Story } from "../editions";
import { preparePhoto } from "../studio/wedding";
import { newId, readerPath, sampleEdition, type GuestPage } from "./shared";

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
};

const defaultHeadline = "A wedding through my eyes";

function newDraft(): Draft {
  return { requestId: newId(), analyticsAttemptId: newId(), crop: 50, headline: "", caption: "", byline: "", sent: false };
}

export default function GuestEditor({
  wedding,
  token,
  example,
  entrySource,
}: {
  wedding: GuestPage;
  token: string;
  example?: Story;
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
  const headline = draft?.headline.trim() || defaultHeadline;
  const sample = wedding.sample ? sampleEdition(wedding.sample) : null;

  const [history, setHistory] = useState<Draft[]>([]);
  const [availability, setAvailability] = useState<string>(wedding.availability);
  const [printed, setPrinted] = useState(!!example);
  const [published, setPublished] = useState(false);
  const [reader, setReader] = useState(wedding.readerToken);
  const [storyId, setStoryId] = useState("");
  const [past, setPast] = useState<Draft>();
  const [sharing, setSharing] = useState(false);
  const [rendered, setRendered] = useState<Draft>();
  const [restoredReceipt, setRestoredReceipt] = useState(false);
  const [retried, setRetried] = useState(false);
  const submitAttempts = useRef(0);
  const startTime = useRef<number>(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const drag = useRef<{ axis: "clientX" | "clientY"; start: number; crop: number; distance: number }>(null);
  const selected = past ?? draft;
  const ready = !!selected && selected === rendered;
  const onPaper = printed || selected?.sent;
  const title = selected?.headline.trim() || defaultHeadline;
  const examplePhoto = sample
    ? imagePath(sample.stories[0].photo)
    : wedding.hasCover
      ? "/api/paper/" + reader + "/photo/opening"
      : null;
  const historyKey = key + ":saved";
  const locked = !!busy || !!draft?.uncertain;
  const joinState = availability === "open" || availability === "paused" || availability === "full" || availability === "expired" ? availability : "unavailable";
  const eventContext = {
    ...wedding.analytics,
    actor_role: example ? "visitor" : "guest",
    surface: "guest_compose",
    mode: example ? "solo_demo" : analyticsMode(wedding.sample, wedding.live),
    entry_source: example ? "demo" : entrySource,
    attempt_id: draft?.analyticsAttemptId,
    ui_language: language,
    onboarding_version: example ? "solo_v1" : "guest_cover_v1",
  } satisfies AnalyticsContext;
  const elapsed = () => Math.max(0, Math.round(performance.now() - startTime.current));
  const attempt = draft?.analyticsAttemptId;
  useAnalyticsView("guest_join_viewed", { ...eventContext, join_state: joinState }, !example && (wedding.analytics?.room_id ?? "join"));
  useAnalyticsView("guest_composer_ready", { ...eventContext, submission_available: availability === "open", duration_ms: elapsed() }, !example && !!draft && (attempt ?? "composer"));
  useAnalyticsView("guest_submission_blocked_viewed", { ...eventContext, join_state: joinState, private_cover_available: true }, !example && availability !== "open" && joinState);
  useAnalyticsView("solo_demo_started", { ...eventContext, sample_id: wedding.sample ?? undefined }, !!example && (attempt ?? false));
  useAnalyticsView("demo_cover_ready", { ...eventContext, sample_id: wedding.sample ?? undefined, duration_ms: elapsed(), photo_source: draft?.photoSource ?? "sample" }, !!example && ready && (attempt ?? false));
  useAnalyticsView("guest_cover_ready", { ...eventContext, duration_ms: elapsed(), before_submission: !draft?.sent, submission_available: availability === "open" }, !example && ready && !past && (attempt ?? false));
  useAnalyticsView("guest_receipt_viewed", { ...eventContext, is_restored: restoredReceipt, is_retry: retried }, !example && !!draft?.sent && !past && (attempt ?? "receipt"));
  function focusTop() {
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }

  useEffect(() => {
    startTime.current = performance.now();
    let active = true;
    async function open() {
      if (example) {
        const photo = await fetch(imagePath(example.photo)).then((r) => r.blob());
        if (active)
          setDraft({
            ...newDraft(),
            photo,
            headline: example.headline,
            caption: example.caption,
            byline: example.by,
            crop: example.y,
          });
        return;
      }
      const [saved, past] = await Promise.all([get<Draft>(key), get<Draft[]>(historyKey)]);
      if (active) {
        setDraft(saved ? { ...saved, analyticsAttemptId: saved.analyticsAttemptId ?? newId() } : newDraft());
        setRestoredReceipt(!!saved?.sent);
        setHistory(past ?? []);
      }
    }
    void open().catch(() => {
      if (active) {
        setDraft(newDraft());
        setStorageNotice("Keep this tab open. Your photo may not survive a refresh.");
      }
    });
    setSharing(typeof navigator.canShare === "function");
    return () => {
      active = false;
    };
  }, [key, historyKey, example]);

  useEffect(() => {
    if (example || !draft) return;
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
          setAvailability(page.availability);
          setReader(page.readerToken);
          setStoryId(page.storyId ?? "");
        }
      } catch {
        /* Keep the local front page available offline. */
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
  }, [token, example, draft?.sent, draft?.requestId]);

  useEffect(() => {
    setImage(undefined);
    if (!selected?.photo) return;
    const src = URL.createObjectURL(selected.photo);
    const img = new window.Image();
    img.src = src;
    let active = true;
    Promise.all([img.decode(), loadType()])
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
  }, [selected?.photo]);

  useEffect(() => {
    if (!selected || !image || !canvas.current || !onPaper) {
      setRendered(undefined);
      return;
    }
    paintCover(canvas.current, {
      photo: image,
      crop: selected.crop,
      headline: title,
      caption: selected.caption,
      by: selected.byline.trim(),
      publication: wedding.publication,
      names: wedding.names,
      place: wedding.date,
    });
    setRendered(selected);
  }, [selected, image, onPaper, wedding, title]);

  async function store(next: Draft) {
    setDraft(next);
    if (example) return;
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
          ...(example && draft.headline === example.headline ? { headline: "", caption: "", byline: "" } : {}),
        });
      } else {
        const result = await fetch(imagePath(source.photo));
        if (!result.ok) throw new Error("Choose another photo.");
        change({
          photo: await result.blob(),photoSource,sourcePhoto:undefined,quarterTurns:0,zoom:1,
          crop: source.y,
          headline: source.headline,
          caption: source.caption,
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
    if (example) {
      change({ sent: true });
      track("demo_story_sent", { ...eventContext, sample_id: wedding.sample ?? undefined, duration_ms: elapsed() }, { once: attempt ?? "sent" });
      focusTop();
      return;
    }
    setBusy("send");
    setError("");
    const attemptNumber = ++submitAttempts.current;
    const isRetry = !!draft.uncertain || attemptNumber > 1;
    setRetried(isRetry);
    track("guest_submit_clicked", { ...eventContext, is_retry: isRetry, attempt_number: attemptNumber, has_byline: !!draft.byline.trim() });
    // Preserve the exact submitted version across an ambiguous network failure.
    await store({ ...draft, uncertain: true });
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
        if (response.status < 500) change({ uncertain: false });
        if (response.status === 409) setAvailability(result.error?.includes("paused") ? "paused" : "full");
        if (response.status === 404) setAvailability("expired");
        setError(result.error || "Couldn't send your story. Try again.");
        return;
      }
      await store({ ...draft, sent: true, uncertain: false });
      focusTop();
    } catch {
      track("guest_submit_failed", { ...eventContext, attempt_number: attemptNumber, failure_origin: "transport", outcome_known: false, error_code: navigator.onLine ? "network" : "offline" });
      setError("We couldn't confirm delivery. Retry this same story when you're back online.");
    } finally {
      setBusy(undefined);
    }
  }
  async function another() {
    if (!draft) return;
    const list = [draft, ...history].slice(0, 5);
    const next = newDraft();
    if (!example) {
      try {
        await setMany([
          [key, next],
          [historyKey, list],
        ]);
      } catch {
        setError("Save your front page before clearing this browser’s copy.");
        return;
      }
      setHistory(list);
    }
    setStoryId("");
    startTime.current = performance.now();
    submitAttempts.current = 0;
    setRestoredReceipt(false);
    setRetried(false);
    setPrinted(false);
    setError("");
    setDraft(next);
    setPublished(false);
    focusTop();
  }
  async function share() {
    canvas.current?.toBlob(async (blob) => {
      try {
        if (!blob) throw new Error();
        const files = [new File([blob], "guestpaper.png", { type: "image/png" })];
        if (!navigator.canShare({ files })) throw new Error();
        await navigator.share({ files, title });
        track("guest_cover_share_result", { ...eventContext, outcome: "shared" });
      } catch (e) {
        track("guest_cover_share_result", { ...eventContext, outcome: (e as Error).name === "AbortError" ? "cancelled" : "failed" });
        if ((e as Error).name !== "AbortError")
          setError("Save the PNG first, then share it from your photos or files.");
      }
    });
  }
  const closed =
    availability === "paused"
      ? "The couple has paused submissions."
      : availability === "full"
        ? "This newspaper is full."
        : availability === "expired"
          ? "This invitation has expired."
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
  const readLink = !example && availability !== "expired" && (
    <Link className="link" href={readerPath(reader) + (storyId ? "#story-" + storyId : "")} onClick={() => track("guest_reader_clicked", { ...eventContext, placement: draft?.sent ? "receipt" : "guest" })}>
      {storyId ? "See my published story" : labels.read}
    </Link>
  );

  return (
    <div ref={top} lang={language} dir={language==="ur"?"rtl":"ltr"} className={"guest-shell" + (example ? " example-editor" : "")}>
      {!example && (
        <>
          <header className="guest-top">
            <Link href="/" className="guest-logo">
              Guestpaper
            </Link>
            <span>{sample ? "Sample wedding" : wedding.live ? "Wedding Edition" : "Rehearsal"}</span>
          </header>
          <section className="guest-heading">
            <p>{wedding.publication}</p>
            <h1>{wedding.names}</h1>
            <p>{wedding.date}</p>
          </section>
        </>
      )}
      {!example && <label className="guest-language"><span className="sr-only">Guest language</span><select value={language} onChange={e=>{
        const next = e.target.value as Language;
        track("guest_language_changed", { ...eventContext, previous_language: language, ui_language: next });
        setLanguage(next);
      }}>
        {Object.entries(languageLabels).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>}
      {closed && !draft?.sent && (
        <p className="closed-note" role="status">
          {closed} You can still make and save a private front page.
        </p>
      )}
      {!draft || !selected ? (
        <p role="status">Opening your front page…</p>
      ) : (
        <div className={"guest-editor" + (selected.photo ? " has-photo" : "")}>
          {selected.photo && (
            <div className={onPaper ? "reveal" : "guest-story-preview"}>
              {onPaper ? (
                <>
                  <canvas ref={canvas} width={1080} height={1350} aria-label={title} />
                  <div className="save-row">
                    <button
                      className="btn red"
                      disabled={!ready}
                      onClick={() =>
                        downloadCover(canvas.current!, "guestpaper.png", () => {
                          track("guest_cover_download_failed", { ...eventContext, error_code: "export_failed" });
                          setError("Try saving again.");
                        }, () => track("guest_cover_download_started", { ...eventContext, ...(!past ? {} : { attempt_id: past.analyticsAttemptId }), before_submission: !selected?.sent, join_state: joinState }))
                      }
                    >
                      {labels.saved}
                    </button>
                    {sharing && (
                      <button className="link" disabled={!ready} onClick={share}>
                        Share image
                      </button>
                    )}
                  </div>
                  <small className="cover-privacy">{labels.savePrivate}</small>
                </>
              ) : (
                image && (
                  <>
                    <img
                      src={image.src}
                      alt="Your selected wedding photo"
                      draggable={false}
                      style={{ objectPosition: selected.crop + "% " + selected.crop + "%" }}
                      onPointerDown={(e) => {
                        if (locked) return;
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
                    <label className="crop">
                      Move photo
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={draft.crop}
                        disabled={locked}
                        onChange={(e) => change({ crop: +e.target.value })}
                      />
                      <button
                        type="button"
                        className="link"
                        disabled={locked}
                        onClick={() => change({ crop: 50 })}
                      >
                        Reset
                      </button>
                    </label>
                    <div className="crop-extras">
                      <button className="link" disabled={locked} onClick={()=>transformPhoto(((draft.quarterTurns??0)+1)%4,draft.zoom??1)}>Rotate 90°</button>
                      <label>Zoom <select aria-label="Zoom" disabled={locked} value={draft.zoom??1} onChange={e=>transformPhoto(draft.quarterTurns??0,+e.target.value)}>
                        {[1,1.25,1.5,1.75,2].map(value=><option key={value} value={value}>{value}×</option>)}
                      </select></label>
                      <button className="link" disabled={locked||(!draft.quarterTurns&&(!draft.zoom||draft.zoom===1))}
                        onClick={()=>transformPhoto(0,1)}>Reset adjustments</button>
                    </div>
                  </>
                )
              )}
            </div>
          )}
          <div className="guest-controls">
            {past ? (
              <>
                <h2>Saved on this device</h2>
                <button className="link" onClick={() => setPast(undefined)}>
                  Back to current story
                </button>
              </>
            ) : draft.sent ? (
              example ? (
                published ? (
                  <>
                    <h2>Published to the sample newspaper</h2>
                    <article className="mini-lead">
                      <strong>{wedding.publication}</strong>
                      <img
                        src={image?.src}
                        alt=""
                        style={{ objectPosition: draft.crop + "% " + draft.crop + "%" }}
                      />
                      <h3>{title}</h3>
                      <p>{draft.caption}</p>
                      {draft.byline && <small>By {draft.byline}</small>}
                    </article>
                    <Link className="btn" href="/studio/new">
                      Create a wedding
                    </Link>
                  </>
                ) : (
                  <>
                    <h2>Review as the couple</h2>
                    <p>Your guest has their own front page. Decide what everyone else gets to see.</p>
                    <div className="sample-review">
                      <img src={image?.src} alt="" />
                      <strong>{title}</strong>
                    </div>
                    <button className="btn" onClick={() => {
                      setPublished(true);
                      track("demo_story_published", { ...eventContext, sample_id: wedding.sample ?? undefined, duration_ms: elapsed() }, { once: attempt ?? "published" });
                    }}>
                      Approve and publish
                    </button>
                    <button className="link" onClick={() => change({ sent: false })}>
                      Return to editing
                    </button>
                  </>
                )
              ) : (
                <>
                  <div className="guest-receipt" role="status">
                    <h2>{storyId ? "Story published" : labels.sent}</h2>
                    <p>
                      {storyId
                        ? "Your story is in the wedding newspaper."
                        : "The couple or their helper will review it before publication."}{" "}
                      Your front page is yours to keep.
                    </p>
                  </div>
                  {readLink}
                  <button className="link" onClick={another}>
                    {closed ? "Make a private front page" : "Add another story"}
                  </button>
                </>
              )
            ) : !draft.photo ? (
              <>
                <div className="guest-intro">
                  <div>
                    <h2>{labels.make}</h2>
                    <p>
                      {labels.intro}{" "}
                      {!closed && language==="en" && "Send it to " + wedding.names + " if you like."}
                    </p>
                  </div>
                  {examplePhoto && (
                    <div className="guest-souvenir" aria-hidden="true">
                      Guestpaper
                      <img
                        src={examplePhoto}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.parentElement!.hidden = true;
                        }}
                      />
                      <small>{wedding.names}</small>
                    </div>
                  )}
                </div>
                {wedding.note && <blockquote>{wedding.note}</blockquote>}
                <div className="guest-pickers">
                  {picker(labels.camera, "environment")}
                  {picker(labels.choose)}
                </div>
                <small>JPEG, PNG or WebP up to 15 MB</small>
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
                {example && <h2>Make the front page</h2>}
                <fieldset disabled={locked} className="guest-fields">
                  <label>
                    {labels.headline}
                    <input
                      value={draft.headline}
                      maxLength={72}
                      placeholder={defaultHeadline}
                      onChange={(e) => change({ headline: e.target.value })}
                    />
                  </label>
                  {!draft.headline && (
                    <div className="guest-prompts">
                      {["One more song before we go", "A toast to the newlyweds", "The view from our table"].map(
                        (prompt) => (
                          <button className="link" key={prompt} onClick={() => change({ headline: prompt })}>
                            {prompt}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                  <label>
                    {labels.caption} <small>{labels.optional}</small>
                    <textarea
                      rows={2}
                      maxLength={155}
                      placeholder="What happened just before this photo?"
                      value={draft.caption}
                      onChange={(e) => change({ caption: e.target.value })}
                    />
                  </label>
                  <label>
                    {labels.byline} <small>{labels.optional}</small>
                    <input
                      maxLength={36}
                      placeholder="Your name or table"
                      value={draft.byline}
                      onChange={(e) => change({ byline: e.target.value })}
                    />
                  </label>
                  {!!draft.caption.trim() && <div className="headline-suggestion">
                    <button type="button" className="link" disabled={writing||draft.caption.trim().length<8} onClick={suggest}>{writing?"Writing…":"Suggest a headline"}</button>
                    {!example && <small>Uses your caption. The photo stays on your device.</small>}
                    {suggested && <button type="button" className="link" onClick={()=>{change({headline:suggested});setSuggested("")}}>Use “{suggested}”</button>}
                  </div>}
                </fieldset>
                <button
                  className="link"
                  disabled={!image}
                  onClick={() => {
                    if (!printed) track("guest_writing_completed", { ...eventContext, has_byline: !!draft.byline.trim(), headline_source: draft.headline.trim() ? "edited" : "default" }, { once: attempt ?? "writing" });
                    setPrinted(!printed);
                    focusTop();
                  }}
                >
                  {printed ? labels.crop : labels.preview}
                </button>
                {(!closed || draft.uncertain) && (
                  <>
                    <p className="guest-status">
                      {example
                        ? "Try both roles privately on this device. Nothing gets uploaded."
                        : draft.uncertain
                          ? "Your story is locked until we confirm delivery. Retrying won’t send a duplicate."
                          : labels.sendForReview}
                    </p>
                    <button className="btn red" disabled={!image || !!busy} onClick={send}>
                      {busy === "send"
                        ? "Sending…"
                        : draft.uncertain
                          ? "Retry delivery"
                          : example
                            ? "Send to sample inbox"
                            : labels.send}
                    </button>
                  </>
                )}
                <div className="guest-pickers replace-photo">{picker("Change photo")}</div>
              </>
            )}
            {busy === "photo" && <p role="status">Opening photo…</p>}
            {error && <p role="alert">{error}</p>}
            {storageNotice && <p role="status">{storageNotice}</p>}
          </div>
        </div>
      )}
      {!example && draft && (
        <details className="local-history">
          <summary>Photos on this device{history.length ? " (" + history.length + " earlier)" : ""}</summary>
          <p>
            Anyone using this browser can reopen your current photo and last five sent covers. Clearing them here
            leaves submitted stories with the couple.
          </p>
          {history.map((d) => (
            <button
              key={d.requestId}
              className="link"
              onClick={() => {
                setPast(d);
                focusTop();
              }}
            >
              {d.headline || defaultHeadline}
            </button>
          ))}
          <button
            className="link"
            disabled={!!busy}
            onClick={async () => {
              if (!confirm("Clear all drafts and front pages for this wedding from this browser?")) return;
              try {
                await Promise.all([del(key), del(historyKey)]);
                setHistory([]);
                setPast(undefined);
                setDraft(newDraft());
                setPrinted(false);
                setStoryId("");
                setError("");
              } catch {
                setError("Couldn't clear local photos. Try again.");
              }
            }}
          >
            Clear local photos
          </button>
        </details>
      )}
    </div>
  );
}
