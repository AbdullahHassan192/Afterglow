"use client";

import {words,languageLabels,type Language} from "./languages";
import {adjustPhoto,fitCombinedUpload} from "./photo-adjustment";
import Image from "next/image";
import Link from "next/link";
import { del, get, set, setMany } from "idb-keyval";
import { useEffect, useRef, useState } from "react";
import { downloadCover, loadType, paintCover } from "../cover";
import { imagePath, type Story } from "../editions";
import { preparePhoto } from "../studio/wedding";
import { newId, readerPath, sampleEdition, type GuestPage } from "./shared";

type Draft = {
  requestId: string;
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
  return { requestId: newId(), crop: 50, headline: "", caption: "", byline: "", sent: false };
}

export default function GuestEditor({
  wedding,
  token,
  example,
}: {
  wedding: GuestPage;
  token: string;
  example?: Story;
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
  const [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const drag = useRef<{ axis: "clientX" | "clientY"; start: number; crop: number; distance: number }>(null);
  const selected = past ?? draft;
  const onPaper = printed || selected?.sent;
  const title = selected?.headline.trim() || defaultHeadline;
  const examplePhoto = sample
    ? imagePath(sample.stories[0].photo)
    : wedding.hasCover
      ? "/api/paper/" + reader + "/photo/opening"
      : null;
  const historyKey = key + ":saved";
  const locked = !!busy || !!draft?.uncertain;
  function focusTop() {
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }

  useEffect(() => {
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
        setDraft(saved ?? newDraft());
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
    setReady(false);
    if (!selected || !image || !canvas.current || !onPaper) return;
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
    setReady(true);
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
  async function choosePhoto(source: File | Story) {
    if (!draft) return;
    setError("");
    setBusy("photo");
    try {
      if (source instanceof File) {
        const photo = await preparePhoto(source);
        change({
          photo,sourcePhoto:undefined,quarterTurns:0,zoom:1,
          crop: 50,
          ...(example && draft.headline === example.headline ? { headline: "", caption: "", byline: "" } : {}),
        });
      } else {
        const result = await fetch(imagePath(source.photo));
        if (!result.ok) throw new Error("Choose another photo.");
        change({
          photo: await result.blob(),sourcePhoto:undefined,quarterTurns:0,zoom:1,
          crop: source.y,
          headline: source.headline,
          caption: source.caption,
          byline: source.by,
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  async function send() {
    if (!draft?.photo || !image || busy || draft.sent) return;
    if (example) {
      change({ sent: true });
      focusTop();
      return;
    }
    setBusy("send");
    setError("");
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
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status < 500) change({ uncertain: false });
        if (response.status === 409) setAvailability(result.error?.includes("paused") ? "paused" : "full");
        if (response.status === 404) setAvailability("expired");
        setError(result.error || "Couldn't send your story. Try again.");
        return;
      }
      await store({ ...draft, sent: true, uncertain: false });
      focusTop();
    } catch {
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
      } catch (e) {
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
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choosePhoto(file);
        }}
      />
    </label>
  );
  const readLink = !example && availability !== "expired" && (
    <Link className="link" href={readerPath(reader) + (storyId ? "#story-" + storyId : "")}>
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
      {!example && <label className="guest-language"><span className="sr-only">Guest language</span><select value={language} onChange={e=>setLanguage(e.target.value as Language)}>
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
                        downloadCover(canvas.current!, "guestpaper.png", () => setError("Try saving again."))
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
                    <button className="btn" onClick={() => setPublished(true)}>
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
                      <button key={story.photo} disabled={locked} onClick={() => choosePhoto(story)}>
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
                          : "The couple and their helper can edit your words and publish your story on the venue screen, in the PDF and to anyone with the newspaper link."}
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
