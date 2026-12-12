"use client";

import Image from "next/image";
import Link from "next/link";
import { get, set } from "idb-keyval";
import { useEffect, useRef, useState } from "react";
import { downloadCover, loadType, paintCover } from "../cover";
import { imagePath, type Story } from "../editions";
import { preparePhoto } from "../studio/wedding";
import { newId, sampleEdition, type GuestPage } from "./shared";

type Draft = {
  requestId: string;
  photo?: Blob;
  crop: number;
  headline: string;
  caption: string;
  byline: string;
  sent: boolean;
};

const defaultHeadline = "A moment at the wedding";

function newDraft(): Draft {
  return { requestId: newId(), crop: 50, headline: "", caption: "", byline: "", sent: false };
}

export default function GuestEditor({ wedding, token }: { wedding: GuestPage; token: string }) {
  const key = "guestpaper:guest:" + token;
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState<"photo" | "send">();
  const [error, setError] = useState("");
  const [image, setImage] = useState<HTMLImageElement>();
  const [storageNotice, setStorageNotice] = useState("");
  const receipt = useRef<HTMLHeadingElement>(null);
  const headline = draft?.headline.trim() || defaultHeadline;
  const sample = wedding.sample ? sampleEdition(wedding.sample) : null;

  useEffect(() => {
    let active = true;
    get<Draft>(key).then(saved => {
      if (active) setDraft(saved ?? newDraft());
    }).catch(() => {
      if (active) {
        setDraft(newDraft());
        setStorageNotice("Keep this tab open. This browser can't restore your draft after a refresh.");
      }
    });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    setImage(undefined);
    if (!draft?.photo) return;
    const url = URL.createObjectURL(draft.photo);
    const photo = new window.Image();
    let active = true;
    photo.src = url;
    photo.decode().then(() => {
      if (active) setImage(photo);
    }).catch(() => {
      if (active) setError("We couldn't open this photo. Try another one.");
    });
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [draft?.photo]);

  useEffect(() => {
    if (draft?.sent) receipt.current?.focus();
  }, [draft?.sent]);

  async function store(next: Draft) {
    setDraft(next);
    try { await set(key, next); }
    catch { setStorageNotice("Keep this tab open. This browser can't restore your draft after a refresh."); }
  }

  function change(patch: Partial<Draft>) {
    if (draft) void store({ ...draft, ...patch });
  }

  async function choosePhoto(source: File | Story) {
    if (!draft) return;
    setError("");
    setBusy("photo");
    try {
      if (source instanceof File) {
        const photo = await preparePhoto(source);
        change({ photo, crop: 50 });
      } else {
        const response = await fetch(imagePath(source.photo));
        if (!response.ok) throw new Error("We couldn't load that sample photo. Try another one.");
        const photo = await response.blob();
        change({ photo, crop: source.y, headline: draft.headline || source.headline, caption: draft.caption || source.caption });
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  async function send() {
    if (!draft?.photo || !image || draft.sent || busy) return;
    setError("");
    setBusy("send");
    // Keep the photo and request ID on a retry, even if the receipt was lost.
    await store(draft);
    const form = new FormData();
    form.set("requestId", draft.requestId);
    form.set("photo", draft.photo, "guest-photo");
    form.set("headline", headline);
    form.set("caption", draft.caption);
    form.set("byline", draft.byline);
    form.set("crop", String(draft.crop));
    try {
      const response = await fetch("/api/join/" + token, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "We couldn't send your story. Try again.");
        return;
      }
      await store({ ...draft, sent: true });
    } catch {
      setError("We couldn't confirm your submission. Your draft is still here. Try sending it again.");
    } finally {
      setBusy(undefined);
    }
  }

  const closed = wedding.availability === "paused" ? "The couple has paused submissions."
    : wedding.availability === "full" ? "This guest link has reached its five-story limit." : "";
  const picker = (label: string, capture?: "environment") => <label className={"btn guest-picker" + (capture ? " camera-picker" : "")}>
    {label}
    <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture={capture}
      disabled={!!busy} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void choosePhoto(file);
      }} />
  </label>;

  return <main className="guest-shell">
    <header className="guest-top"><Link href="/" className="guest-logo">Guestpaper</Link>
      <span>{sample ? "Demo wedding" : "Rehearsal"}</span>
    </header>
    <section className="guest-heading">
      <p>{wedding.publication}</p>
      <h1>{wedding.names}</h1>
      <p>{wedding.date}</p>
    </section>
    {!draft ? <p role="status" className="guest-status">Opening your draft…</p> :
      <div className={"guest-editor" + (draft.photo ? " has-photo" : "")}>
        {draft.photo && <article aria-label="Story preview" className="guest-story-preview">
          {image && <img src={image.src} alt="Your selected wedding photo" width={984} height={600}
            style={{ objectPosition: `${draft.crop}% ${draft.crop}%` }} />}
          {!draft.sent && <label className="crop">Crop position
            <input type="range" min={0} max={100} value={draft.crop} disabled={!!busy || !image}
              onChange={event => change({ crop: Number(event.target.value) })} />
          </label>}
          <h2>{headline}</h2>
          {draft.caption && <p>{draft.caption}</p>}
          {draft.byline.trim() && <small>By {draft.byline.trim()}</small>}
        </article>}
        <div className="guest-controls">
          {draft.sent ? <div className="guest-receipt">
            <h2 tabIndex={-1} ref={receipt}>Story sent</h2>
            <p>{sample ? "Your story is in the demo's pending list." : "The couple can now see your photo and words in their private pending list."}</p>
          </div> : <>
            <h2>{draft.photo ? "Add the details" : "Share a wedding story"}</h2>
            {!draft.photo && <p>Choose a photo and add a short headline for the couple's newspaper.</p>}
            <div className="guest-pickers">
              {picker(draft.photo ? "Retake photo" : "Take a photo", "environment")}
              {picker(draft.photo ? "Choose another photo" : "Choose from phone")}
            </div>
            {sample && !draft.photo && <div className="guest-samples">
              {sample.stories.map(story => <button key={story.photo} type="button" disabled={!!busy}
                onClick={() => void choosePhoto(story)}>
                <Image src={imagePath(story.photo)} alt="" height={53} width={65} unoptimized />
                <span>{story.headline}</span>
              </button>)}
            </div>}
            {busy === "photo" && <p role="status">Opening your photo…</p>}
            {draft.photo && <fieldset disabled={!!busy} className="guest-fields">
              <label>Headline <input value={draft.headline} maxLength={72} placeholder={defaultHeadline}
                onChange={event => change({ headline: event.target.value })} /></label>
              {!draft.headline && <div className="guest-prompts" aria-label="Headline ideas">
                {["The dance floor fills up", "A toast to the newlyweds"].map(prompt =>
                  <button type="button" className="link" key={prompt}
                    onClick={() => change({ headline: prompt })}>{prompt}</button>)}
              </div>}
              <label>Caption <small>Optional</small><textarea rows={3} maxLength={155}
                placeholder="What was happening here?" value={draft.caption}
                onChange={event => change({ caption: event.target.value })} /></label>
              <label>Byline <small>Optional</small><input maxLength={36} value={draft.byline} placeholder="Your name"
                onChange={event => change({ byline: event.target.value })} /></label>
            </fieldset>}
          </>}
          {storageNotice && <p className="guest-status">{storageNotice}</p>}
          {error && <p role="alert">{error}</p>}
          {draft.photo && <>
            {!draft.sent && !closed && <>
              <p className="guest-status">{sample
                ? "Your photo and words will appear in this demo's pending list."
                : "The couple will receive your photo and words for review."}</p>
              <button className="btn red" disabled={!image || !!busy} onClick={() => void send()}>
                {busy === "send" ? "Sending…" : "Send to the editors"}
              </button>
            </>}
            {!draft.sent && closed && <p className="guest-status">{closed} You can still save a personal cover.</p>}
            {draft.sent && !closed && <button className="btn red" onClick={() => {
              setError("");
              void store(newDraft());
            }}>Send another story</button>}
            <PersonalCover key={draft.requestId} cover={image && {
              photo: image, crop: draft.crop, headline, caption: draft.caption, by: draft.byline.trim(),
              publication: wedding.publication, names: wedding.names, place: wedding.date,
            }} />
          </>}
        </div>
      </div>}
  </main>;
}

function PersonalCover({ cover }: { cover?: Parameters<typeof paintCover>[1] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !cover) return;
    let active = true;
    loadType().then(() => {
      if (!active || !canvas.current) return;
      paintCover(canvas.current, cover);
      setReady(true);
    }).catch(() => {
      if (active) setError("We couldn't draw your cover. Close the preview and try again.");
    });
    return () => { active = false; };
  }, [open, cover]);

  return <>
    <button type="button" className="link guest-cover-link" disabled={!cover} onClick={() => {
      setError("");
      setOpen(true);
      dialog.current?.showModal();
    }}>Preview a personal cover</button>
    <dialog className="guest-cover-dialog" ref={dialog} aria-labelledby="guest-cover-title" onClose={() => {
      setOpen(false);
      setReady(false);
    }}>
      <button type="button" className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
      <h2 id="guest-cover-title">Your personal cover</h2>
      {open && <canvas width={1080} height={1350} ref={canvas} aria-label={(cover?.headline ?? "") + ". " + (cover?.caption ?? "")} />}
      {!ready && !error && <p role="status">Preparing your cover…</p>}
      {error && <p role="alert">{error}</p>}
      <button className="btn red" disabled={!ready} onClick={() => {
        if (canvas.current) downloadCover(canvas.current, "guestpaper.png", () => setError("We couldn't save the cover. Try again."));
      }}>Save my front page</button>
    </dialog>
  </>;
}
