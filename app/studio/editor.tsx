"use client";

import Link from "next/link";
import { del, get, set } from "idb-keyval";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { downloadCover, loadType, paintCover } from "../cover";
import { track, useAnalyticsView } from "../analytics/browser";
import type { AnalyticsContext } from "../analytics/events";
import { newId } from "../guest/shared";

import { EmailLinkProblem, SignIn, useHost } from "./auth";
import { Conflict, readPhoto, readWedding, saveWedding } from "./supabase";
import { rehearsalKey, type RehearsalLink } from "./rehearsal";
import RehearsalInvite from "./rehearsal-invite";
import { weddingEdition } from "../checkout/offer";
import { viewFromHash } from "./sections";
import { StudioHeader, StudioNav, useStudioView } from "./studio-chrome";
import NewRehearsal from "./new-rehearsal";
import { blankDraft, couple, dateLine, preparePhoto, suggestedTitle, title, type Draft } from "./wedding";

export default function Editor({ id }: { id: string }) {
  const { host, emailLink } = useHost();
  // Every new wedding starts as a rehearsal. Signing in happens when the couple goes live.
  if (id === "new" && !(emailLink && "problem" in emailLink)) return <NewRehearsal />;
  if (host === undefined || emailLink === undefined) return <p className="notice">Opening your wedding…</p>;
  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (id !== "new" && !host)
    return (
      <div className="library">
        <SignIn />
      </div>
    );
  return (
    <Workspace
      key={id === "new" ? id : host?.id}
      id={id}
      owner={host?.id}
      saveAfterSignIn={id === "new" ? emailLink?.draftId : undefined}
    />
  );
}

const anonymousKey = "guestpaper:new";

function Workspace({
  id,
  owner,
  saveAfterSignIn,
}: {
  id: string;
  owner?: string;
  saveAfterSignIn?: string | null;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [rehearsal, setRehearsal] = useState<RehearsalLink>();
  const creatingRehearsal = useRef(false);
  useEffect(() => {
    if(id==="new") void get<RehearsalLink>(rehearsalKey).then(saved => {
      if(saved && Date.parse(saved.expiresAt)>Date.now()) setRehearsal(saved);
    }).catch(() => {});
  },[id]);
  const [savedPhoto, setSavedPhoto] = useState<Blob>();
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [local, setLocal] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [view, go, setView] = useStudioView("details", viewFromHash);
  const analytics = {
    actor_role: "host", surface: "studio", mode: draft?.access_level === "paid" ? "live" : "rehearsal",
    draft_key: draft?.id, wedding_id: draft?.revision ? draft.id : undefined, onboarding_version: "host_rehearsal_v1",
  } satisfies AnalyticsContext;
  const [preview, setPreview] = useState(false);
  useAnalyticsView("studio_section_viewed", { ...analytics, section: view }, draft?.revision ? `${id}:${view}` : false);
  const form = useRef<HTMLFormElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const auth = useRef<HTMLDialogElement>(null);
  const [initialOwner] = useState(owner);
  const cacheKey = initialOwner ? "guestpaper:" + initialOwner + ":" + id : anonymousKey;
  const restoredAnonymous = useRef(false);
  const triedAutoSave = useRef(false);

  useEffect(() => {
    if (initialOwner && initialOwner !== owner) location.reload();
    if (owner) auth.current?.close();
  }, [owner, initialOwner]);

  useEffect(() => {
    let active = true;
    async function open() {
      let stored = await get<Draft>(cacheKey).catch(() => {
        setLocal("This browser can't keep edits after refresh.");
        return undefined;
      });
      if (!stored && initialOwner && id === "new") {
        stored = await get<Draft>(anonymousKey).catch(() => undefined);
        restoredAnonymous.current = !!stored;
      }
      const cloud = id === "new" ? undefined : await readWedding(id);
      if (!active) return;
      if (cloud?.access_level === "paid" && !location.hash && !stored) setView("reception");
      const w: Draft = stored ? { ...stored, access_level: cloud?.access_level } : cloud ?? blankDraft();
      setDraft(w);
      if (stored) {
        track("host_draft_resumed", { actor_role: "host", surface: "studio", mode: cloud?.access_level === "paid" ? "live" : "rehearsal", draft_key: stored.id, wedding_id: cloud?.id });
        setDirty(true);
        setLocal("Draft restored from this browser.");
        if (cloud && cloud.revision !== stored.revision) setConflict(true);
      }
      if (w.cover_path && w.replacement === undefined) {
        const photo = await readPhoto(w.cover_path);
        if (active) setSavedPhoto(photo);
      }
    }
    open().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, id, initialOwner]);

  const photo = draft?.replacement === undefined ? savedPhoto : draft.replacement;
  const [image, setImage] = useState<HTMLImageElement>();
  useAnalyticsView("host_preview_ready", { ...analytics, has_cover: !!photo, has_opening_story: !!draft?.opening_story.trim() },
    preview && ready && !!draft?.partner_one.trim() && !!draft.partner_two.trim() && !!draft.wedding_date && draft.id);
  useEffect(() => {
    let active = true;
    const url = photo && URL.createObjectURL(photo);
    const img = url ? new Image() : undefined;
    if (img && url) img.src = url;
    setReady(false);
    Promise.all([loadType(), img?.decode()])
      .then(() => {
        if (active) {
          setImage(img);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setError("We couldn't draw this cover. Try another photo or reload.");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);

  useEffect(() => {
    if (!draft || !canvas.current || !ready) return;
    paintCover(canvas.current, {
      wedding: true,
      publication: title(draft),
      photo: image,
      crop: draft.crop,
      names: draft.venue.trim() || "Vol. I, No. 1",
      place: dateLine(draft.wedding_date),
      headline: couple(draft) || "Your names here",
      caption: draft.opening_story,
      note: draft.editor_note,
      by: "",
    });
  }, [draft, image, ready]);

  async function clearLocal() {
    await del(cacheKey);
    if (restoredAnonymous.current) await del(anonymousKey);
  }

  function change(patch: Partial<Draft>) {
    const next = { ...draft!, ...patch };
    if (!next.revision) track("host_draft_started", { ...analytics, draft_key: next.id }, { once: next.id });
    setDraft(next);
    setDirty(true);
    setLocal("Saving in this browser…");
    set(cacheKey, next)
      .then(() => setLocal("Draft saved in this browser."))
      .catch(() => setLocal("This browser can't keep edits after refresh."));
  }

  async function choosePhoto(file: File) {
    setBusy(true);
    setError("");
    try {
      change({ replacement: await preparePhoto(file), crop: 50 });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(user: string, copy = false) {
    auth.current?.close();
    setBusy(true);
    setError("");
    try {
      const input = copy ? { ...draft!, id: newId(), revision: 0, cover_path: null, replacement: photo } : draft!;
      const saved = await saveWedding(input, user);
      const confirmed = { ...analytics, draft_key: input.id, wedding_id: saved.id };
      if (input.revision) track("host_wedding_updated", confirmed);
      else track("host_wedding_saved", { ...confirmed, has_cover: !!saved.cover_path, has_opening_story: !!saved.opening_story.trim() }, { once: saved.id });
      await clearLocal().catch(() => setLocal("We couldn't clear the local copy."));
      if (saved.id !== id) {
        location.replace("/studio/" + saved.id + (id === "new" ? "#card" : ""));
        return;
      }
      setSavedPhoto(photo || undefined);
      setDraft(saved);
      setDirty(false);
      setLocal("");
      setBusy(false);
    } catch (e) {
      track("host_save_failed", { ...analytics, error_code: e instanceof Conflict ? "conflict" : "unavailable" });
      if (e instanceof Conflict) setConflict(true);
      else setError((e as Error).message);
      setBusy(false);
    }
  }

  const finishSave = useEffectEvent(() => {
    if (!draft || !owner || !saveAfterSignIn || triedAutoSave.current) return;
    triedAutoSave.current = true;
    if (draft.id !== saveAfterSignIn) {
      track("host_save_resume_result", { ...analytics, outcome: "missing" });
      setError("We couldn't find the draft you asked to save. Check the original Guestpaper tab.");
      return;
    }
    if (!form.current?.checkValidity()) {
      track("host_save_resume_result", { ...analytics, outcome: "invalid" });
      setError("You're signed in. Check the names and date, then choose Save wedding.");
      return;
    }
    track("host_save_resume_result", { ...analytics, outcome: "restored" });
    void save(owner);
  });

  useEffect(() => {
    finishSave();
  }, [draft, owner, saveAfterSignIn]);

  async function startRehearsal() {
    if (!draft || creatingRehearsal.current || !form.current?.reportValidity()) return;
    creatingRehearsal.current = true;
    setBusy(true);
    setError("");
    try {
      const pendingKey = "guestpaper:rehearsal-start:" + draft.id;
      const pending = await get<{ id:string; editor:string }>(pendingKey) ?? { id:newId(), editor:newId() };
      await set(pendingKey, pending);
      const body = new FormData();
      body.set("id", pending.id);
      for (const key of ["partner_one","partner_two","wedding_date","publication","venue","opening_story","editor_note","crop"] as const)
        body.set(key, String(draft[key] ?? ""));
      if (photo) body.set("cover", photo, "cover.jpg");
      const response = await fetch("/api/rehearsal", { method:"POST", headers:{Authorization:"Bearer "+pending.editor}, body, signal:AbortSignal.timeout(30000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await set(rehearsalKey, { ...result, editor:pending.editor });
      await del(pendingKey).catch(() => {});
      location.assign("/studio/rehearsal");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not start this rehearsal. Try again.");
    } finally {
      creatingRehearsal.current = false;
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    track("host_save_clicked", { ...analytics, authenticated: !!owner, save_kind: conflict ? "copy" : draft?.revision ? "update" : "new" });
    if (owner) {
      void save(owner, conflict);
      return;
    }
    try {
      await set(cacheKey, draft!);
      auth.current?.showModal();
    } catch {
      setError(
        "This browser couldn't keep your draft for the sign-in link. Open My weddings in another tab and sign in there, then come back to save.",
      );
    }
  }

  if (!draft)
    return (
      <div className="notice">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Link href="/studio" className="link">
              Back to my weddings
            </Link>
            <button className="link" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        ) : (
          "Loading your draft…"
        )}
      </div>
    );

  // Before → Guest page saves the welcome on its own, along with any other edits waiting here.
  async function saveWelcome(note: string) {
    if (!owner) throw new Error("Sign in to save your guest page.");
    try {
      const saved = await saveWedding({ ...draft!, editor_note: note, replacement: draft!.replacement }, owner);
      await clearLocal().catch(() => {});
      setSavedPhoto(photo || undefined);
      setDraft(saved);
      setDirty(false);
      setLocal("");
    } catch (e) {
      if (e instanceof Conflict) setConflict(true);
      throw e;
    }
  }
  function goLive() {
    track("edition_upgrade_clicked", { ...analytics, surface: "studio", placement: "studio", offer_code: weddingEdition.code,
      amount_minor: weddingEdition.amount, currency: weddingEdition.currency });
    location.assign("/checkout?wedding=" + draft!.id);
  }

  const missingPhoto = !!draft.cover_path && draft.replacement === undefined && !savedPhoto;
  const savedToAccount = draft.revision > 0 && !dirty;
  const names = couple(draft);
  return (
    <>
      {draft.revision > 0 && (
        <>
          <StudioHeader names={names} live={draft.access_level === "paid"} date={dateLine(draft.wedding_date)} goLive={goLive} />
          <StudioNav view={view} go={go} />
        </>
      )}
      <div className={"workbench" + (view === "details" ? "" : " tucked") + (preview ? " previewing" : "")}>
        <div className="view-toggle">
          <button aria-pressed={!preview} onClick={() => setPreview(false)}>
            Edit details
          </button>
          <button aria-pressed={preview} onClick={() => setPreview(true)}>
            Preview
          </button>
        </div>
        <form className="settings" ref={form} onSubmit={submit}>
          {draft.revision ? <h2>Wedding details</h2> : <h1>Create your wedding</h1>}
          {rehearsal && <Link href="/studio/rehearsal" className="link">Resume your rehearsal</Link>}
          <p className="sync" role="status">
            {savedToAccount
              ? "Wedding saved to your account."
              : local ||
                "Start with two names and a date. Your draft stays in this browser until you save it. Try up to five stories in a free rehearsal."}
          </p>
          {draft.revision > 0 && (
            <button type="button" className="link self-start" onClick={() => go("card")}>
              Set up your table card
            </button>
          )}
          <fieldset disabled={busy}>
            <div className="pair">
              <label>
                First partner
                <input
                  required
                  maxLength={36}
                  pattern=".*\S.*"
                  value={draft.partner_one}
                  placeholder="First name"
                  onChange={(e) => change({ partner_one: e.target.value })}
                />
              </label>
              <label>
                Second partner
                <input
                  required
                  maxLength={36}
                  pattern=".*\S.*"
                  value={draft.partner_two}
                  placeholder="First name"
                  onChange={(e) => change({ partner_two: e.target.value })}
                />
              </label>
            </div>
            <label>
              Wedding date
              <input
                required
                type="date"
                min="1900-01-01"
                max="2200-12-31"
                value={draft.wedding_date}
                onChange={(e) => change({ wedding_date: e.target.value })}
              />
            </label>
            <label>
              Newspaper title
              <input
                maxLength={60}
                value={draft.publication ?? suggestedTitle(draft)}
                onFocus={(e) => {
                  if (draft.publication === null) e.target.select();
                }}
                onChange={(e) => change({ publication: e.target.value })}
              />
            </label>
            {draft.publication !== null && (
              <button type="button" className="link reset-title" onClick={() => change({ publication: null })}>
                Use suggested name
              </button>
            )}
            <label>
              Venue <small>Optional</small>
              <input
                maxLength={64}
                placeholder="Venue or city"
                value={draft.venue}
                onChange={(e) => change({ venue: e.target.value })}
              />
            </label>
            <div className="photo-row">
              <label className="upload">
                {photo && <img src={image?.src} alt="" />}
                <span className="link">{photo || missingPhoto ? "Change cover photo" : "Add a cover photo"}</span>
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void choosePhoto(file);
                  }}
                />
              </label>
              {photo || missingPhoto ? (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setError("");
                    change({ replacement: null, crop: 50 });
                  }}
                >
                  Remove
                </button>
              ) : (
                <small>Optional, up to 15 MB</small>
              )}
            </div>
            {photo && (
              <label className="crop">
                Crop position
                <input
                  type="range"
                  value={draft.crop}
                  min={0}
                  max={100}
                  onChange={(e) => change({ crop: Number(e.target.value) })}
                />
              </label>
            )}
            <label>
              Opening story <small>Optional</small>
              <textarea
                rows={3}
                maxLength={280}
                value={draft.opening_story}
                placeholder="How did you meet?"
                onChange={(e) => change({ opening_story: e.target.value })}
              />
            </label>
            {!draft.revision && (
            <label>
                Guest welcome <small>Optional</small>
                <textarea
                  rows={2}
                  maxLength={155}
                  value={draft.editor_note}
                  placeholder="What would you love your guests to share?"
                  onChange={(e) => change({ editor_note: e.target.value })}
                />
              </label>
            )}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          {conflict && (
            <div role="alert">
              Another copy of this wedding has been saved. Keep your edits in a new wedding or{" "}
              <button
                type="button"
                className="link"
                onClick={async () => {
                  await clearLocal();
                  location.assign("/studio/" + draft.id);
                }}
              >
                discard these edits and open the saved wedding
              </button>
              .
            </div>
          )}
          {!draft.revision && <>
            <button type="button" className="btn red" disabled={busy || missingPhoto} onClick={startRehearsal}>Start free rehearsal</button>
            <small>No account needed. Your rehearsal links work for 24 hours.</small>
          </>}
          {savedToAccount ? (
            <button
              type="button"
              className="link self-start"
              disabled={missingPhoto}
              onClick={() => go("card")}
            >
              Try the guest page
            </button>
          ) : (
            <button type="submit" className={draft.revision ? "btn red" : "btn outline-btn"} disabled={busy || missingPhoto}>
              {busy
                ? "Saving…"
                : conflict
                  ? "Save as a new wedding"
                  : draft.revision
                    ? "Save changes"
                    : "Save wedding"}
            </button>
          )}
          {dirty && !conflict && (
            <button
              type="button"
              className="link self-start"
              disabled={busy}
              onClick={async () => {
                if (!confirm("Discard the edits on this device? This cannot be undone.")) return;
                try {
                  await clearLocal();
                  location.reload();
                } catch {
                  setError("We couldn't clear the local copy. Try again.");
                }
              }}
            >
              Discard local edits
            </button>
          )}
        </form>
        <div className="print-column">
          <div className="print-desk">
            <h2 className="cover-preview-title">Wedding cover preview</h2>
            <canvas
              width={1080}
              height={1350}
              ref={canvas}
              aria-label={title(draft) + ". " + names + ". " + draft.opening_story}
            />
            <div className="cover-downloads">
              <button
                className="link"
                disabled={!ready || missingPhoto}
                onClick={() =>
                  downloadCover(canvas.current!, "wedding-front-page.png", () =>
                    setError("We couldn't save the image. Try again."),
                  )
                }
              >
                Download cover PNG
              </button>
              {draft.revision > 0 && (
                <button className="link" onClick={() => go("newspaper")}>
                  Newspaper
                </button>
              )}
            </div>
            {preview && dirty && (
              <button
                className="btn red"
                onClick={() => {
                  setPreview(false);
                  requestAnimationFrame(() => draft.revision ? form.current?.requestSubmit() : void startRehearsal());
                }}
              >
                {draft.revision ? "Save wedding" : "Start free rehearsal"}
              </button>
            )}
            {draft.revision > 0 && dirty && (
              <p className="keepsake-note">Save your changes to include them in the PDF.</p>
            )}
          </div>
        </div>

        <dialog className="auth-dialog" ref={auth} aria-labelledby="sign-title">
          <button type="button" className="close" aria-label="Close" onClick={() => auth.current?.close()}>
            ×
          </button>
          <SignIn draftId={draft.id} onVerified={(user) => void save(user)} />
        </dialog>

      </div>
      {draft.revision > 0 && (
        <RehearsalInvite publication={title(draft)} date={dateLine(draft.wedding_date)} weddingDate={draft.wedding_date}
          opening={draft.opening_story} crop={draft.crop} cover={!!draft.cover_path} weddingId={draft.id} names={names}
          partners={[draft.partner_one, draft.partner_two]} view={view} navigate={go} dirty={dirty}
          welcome={{ value: draft.editor_note, save: saveWelcome }} />
      )}
    </>
  );
}
