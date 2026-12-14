"use client";

import Link from "next/link";
import { del, get } from "idb-keyval";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { InviteCard } from "../../guest/invite";
import { screenRequest, StoryInbox } from "../../guest/inbox";
import { joinPath, readerPath, screenPath } from "../../guest/shared";
import { useInbox } from "../../guest/use-inbox";
import { voteResults } from "../../vote-results";
import { Album } from "../album";
import { EmailLinkProblem, SignIn, useHost } from "../auth";
import { DownloadPhotos } from "../download-photos";
import { GuestSettings } from "../presentation-settings";
import { HostGame } from "../game";
import { NewspaperEditor } from "../newspaper";
import { ProjectorPanel } from "../projector-panel";
import { rehearsalKey, type RehearsalDeskData, type RehearsalLink } from "../rehearsal";
import { viewFromHash, type StudioView } from "../sections";
import { CopyLink, goLiveLabel, StudioHeader, StudioNav, useStudioView } from "../studio-chrome";
import { db } from "../supabase";
import { couple, dateLine, preparePhoto, suggestedTitle, title, type Wedding } from "../wedding";
import { Tour } from "../tour/tour";

async function send(url: string, editor: string, body: object, method = "PATCH") {
  const response = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + editor, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error ?? "Could not save this change. Try again.");
  }
}

export default function RehearsalDesk() {
  const [link, setLink] = useState<RehearsalLink | null>();
  const [expired, setExpired] = useState(false);
  const [view, go] = useStudioView("details", viewFromHash);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const claiming = useRef(false);
  const upgrade = useRef<HTMLDialogElement>(null);
  const { host, emailLink } = useHost();
  const open = useCallback(
    (next: StudioView) => {
      go(next);
      setNotice("");
    },
    [go],
  );

  useEffect(() => {
    void get<RehearsalLink>(rehearsalKey)
      .then((saved) => setLink(saved ?? null))
      .catch(() => setLink(null));
  }, []);
  const load = useCallback(async (): Promise<RehearsalDeskData> => {
    const response = await fetch("/api/rehearsal", {
      headers: { Authorization: "Bearer " + link!.editor },
      cache: "no-store",
    });
    if (response.status === 404) setExpired(true);
    if (!response.ok) throw new Error();
    return response.json();
  }, [link]);
  const { data, error, refresh } = useInbox(link && !expired ? load : null);

  const claim = useCallback(async () => {
    if (!link || claiming.current) return;
    claiming.current = true;
    setBusy(true);
    setNotice("");
    try {
      const token = (await db?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Sign in to keep your rehearsal and open checkout.");
      await send("/api/rehearsal", token, { weddingId: link.weddingId, editor: link.editor }, "PUT");
      await del(rehearsalKey).catch(() => {});
      location.assign("/checkout?wedding=" + link.weddingId);
    } catch (error) {
      claiming.current = false;
      setBusy(false);
      setNotice(error instanceof Error ? error.message : "Could not open checkout. Try again.");
    }
  }, [link]);
  useEffect(() => {
    if (host && emailLink && "draftId" in emailLink && emailLink.draftId === link?.weddingId) void claim();
  }, [host, emailLink, link, claim]);

  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (link === undefined || (!data && !error && link && !expired))
    return <p className="notice">Opening your rehearsal...</p>;
  if (!link || expired)
    return (
      <section className="library">
        <h1>{expired ? "This rehearsal has ended" : "Start a rehearsal"}</h1>
        <p>
          {expired
            ? "Rehearsal links work for 24 hours. Start a new rehearsal to get a new guest QR code."
            : "Open the rehearsal in the browser where you started it, or start a new one."}
        </p>
        <Link href="/studio/new" className="btn red">
          Start a new rehearsal
        </Link>
      </section>
    );
  if (!data)
    return (
      <p className="notice" role="alert">
        {error}{" "}
        <button className="link" onClick={refresh}>
          Try again
        </button>
      </p>
    );

  const { room, inbox, wedding } = data;
  const names = couple(wedding);
  const partners = [wedding.partner_one, wedding.partner_two] as const;
  const paper = readerPath(room.reader_token);
  const cover = wedding.cover_path ? "/api" + paper + "/photo/opening?v=" + wedding.cover_path.split("/").at(-1) : undefined;
  const approved = inbox.stories.filter((story) => story.status === "approved");
  const goLive = () => (host ? void claim() : upgrade.current?.showModal());
  const update = async (input: object, endpoint = "/api/rehearsal") => {
    await send(endpoint, link.editor, input);
    await refresh();
  };
  const saveSetting = async (input: object) => {
    setNotice("");
    try {
      await update(input);
      setNotice("Settings saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this change.");
    }
  };

  return (
    <>
      <StudioHeader names={names} live={false} expiresAt={link.expiresAt} goLive={goLive} busy={busy} />
      <StudioNav view={view} go={open} />
      <section className="reception">
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="link" onClick={refresh}>
              Refresh
            </button>
          </p>
        )}
        {notice && <p role="status">{notice}</p>}

        {view === "details" && (
          <div className="reception-grid">
            <Details key={wedding.id} wedding={wedding} save={update} />
            <aside>
              <CoverPhoto key={wedding.cover_path ?? "none"} photo={cover} editor={link.editor} refresh={refresh} />
            </aside>
          </div>
        )}
        {view === "card" && (
          <div className="reception-grid">
            <div>
              <h2>Table card</h2>
              <p>
                Print a card for each table. Guests scan the QR code to send photos and notes. Try it now: scan it with
                your phone or open the guest page in another tab.
              </p>
              <InviteCard token={room.join_token} names={names} newspaper={title(wedding)} weddingId={wedding.id} mode="Rehearsal" />
            </div>
            <aside>
              <h3>Rehearsal limits</h3>
              <p>
                A rehearsal accepts five photos and three notes from guests. Sample content doesn&rsquo;t count.
              </p>
            </aside>
          </div>
        )}
        {view === "guest" && (
          <GuestSettings
            key={room.id}
            value={room.guest_style}
            title={title(wedding)}
            names={names}
            date={dateLine(wedding.wedding_date)}
            guestUrl={joinPath(room.join_token)}
            cover={cover}
            welcome={{
              value: wedding.editor_note,
              save: (note) => update({ action: "welcome", note, opening: wedding.opening_story }),
            }}
            save={(settings) => update({ action: "presentation", kind: "guest", settings })}
          />
        )}
        {view === "game" && (
          <div className="reception-grid">
            <div data-tour="game">
              <HostGame
                key={room.id}
                room={room}
                partners={partners}
                refresh={refresh}
                saveQuestions={(questions) => send("/api/rehearsal", link.editor, { action: "game", questions })}
              />
            </div>
            <aside>
              <h3>How the game works</h3>
              <p>
                Guests vote on the guest page. You see the votes here, and the results go on the last page of your
                newspaper.
              </p>
            </aside>
          </div>
        )}
        {view === "reception" && (
          <div className="reception-grid during">
            <div>
              <StoryInbox
                stories={inbox.stories}
                capacity={inbox.capacity}
                noteCapacity={inbox.noteCapacity}
                refresh={refresh}
                moderate={(edit) => update(edit, "/api/demo")}
              />
              <div className="collection">
                <p>{room.open ? "Guests can send photos, leave a note and vote." : "Submissions and voting are paused."}</p>
                <button className="link" onClick={() => void saveSetting({ action: "submissions", open: !room.open })}>
                  {room.open ? "Pause submissions" : "Resume submissions"}
                </button>
              </div>
            </div>
            <ProjectorPanel
              inbox={inbox}
              preview={screenPath(room.reader_token)}
              title={title(wedding)}
              room={room}
              update={(change) => update(screenRequest(change), "/api/demo")}
              saveStyle={(settings) => update({ action: "presentation", kind: "projector", settings })}
              setInterval={(seconds) => update({ action: "timing", seconds })}
              setScene={(scene) => update({ action: "scene", scene })}
              step={(step) => update({ action: "step", step })}
            />
          </div>
        )}
        {view === "newspaper" && (
          <>
            <div className="view-intro">
              <h2>Your newspaper</h2>
              <p>
                We&rsquo;ve laid out your pages from the approved photos and notes. Change anything, then print or save
                a PDF. A rehearsal newspaper carries a watermark.
              </p>
            </div>
            <NewspaperEditor
              pub={{
                title: title(wedding),
                date: dateLine(wedding.wedding_date),
                room: room.id,
                proof: true,
                editorToken: link.editor,
              }}
              cover={{
                id: "opening",
                headline: names,
                caption: wedding.opening_story,
                byline: "",
                crop: wedding.crop,
                photo: wedding.cover_path ? "/api" + paper + "/photo/opening" : undefined,
              }}
              votes={voteResults(room, partners, room.show_samples !== false)}
              partners={partners}
              entries={approved}
            />
          </>
        )}
        {view === "album" && (
          <div className="view-wide">
            <h2>Album</h2>
            <p>Every photo and note from your guests, including the ones you declined.</p>
            <Album room={room} stories={inbox.stories} partners={partners} />
            <DownloadPhotos weddingId={wedding.id} editorToken={link.editor} />
          </div>
        )}
        {view === "share" && (
          <div className="reception-grid">
            <div>
              <h2>Share your newspaper</h2>
              <p>Anyone with the link can read your opening story and the approved photos online.</p>
              <CopyLink path={paper} label="Copy newspaper link" />
              <p>
                <a className="link" href={paper} target="_blank" rel="noreferrer">
                  Read online
                </a>
              </p>
            </div>
          </div>
        )}
      </section>
      <Tour
        weddingId={wedding.id}
        roomId={room.id}
        names={names}
        wedding={wedding}
        questions={room.questions ?? []}
        stories={inbox.stories}
        show={open}
        goLive={goLive}
        goLiveLabel={busy ? "Opening checkout..." : goLiveLabel}
      />
      <dialog ref={upgrade} className="auth-dialog" aria-labelledby="sign-title">
        <button className="close" aria-label="Close" onClick={() => upgrade.current?.close()}>
          ×
        </button>
        <SignIn draftId={link.weddingId} onVerified={() => void claim()} />
        {notice && <p role="alert">{notice}</p>}
      </dialog>
    </>
  );
}

// Before → Details: who, when and where, and the opening story on the newspaper's first page.
function Details({ wedding, save }: { wedding: Wedding; save: (body: object) => Promise<void> }) {
  const [form, setForm] = useState({
    partner_one: wedding.partner_one,
    partner_two: wedding.partner_two,
    wedding_date: wedding.wedding_date,
    publication: wedding.publication ?? "",
    venue: wedding.venue,
    opening: wedding.opening_story,
  });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setNotice("");
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { opening, ...details } = form;
      await save({ action: "details", ...details });
      if (opening !== wedding.opening_story)
        await save({ action: "welcome", note: wedding.editor_note, opening });
      setNotice("Details saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your details.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="wedding-tools settings details-form" onSubmit={submit} data-tour="details">
      <h2>Wedding details</h2>
      <fieldset disabled={busy}>
        <div className="pair">
          <label>
            First partner
            <input required maxLength={36} pattern=".*\S.*" value={form.partner_one}
              onChange={(e) => edit({ partner_one: e.target.value })} />
          </label>
          <label>
            Second partner
            <input required maxLength={36} pattern=".*\S.*" value={form.partner_two}
              onChange={(e) => edit({ partner_two: e.target.value })} />
          </label>
        </div>
        <label>
          Wedding date
          <input required type="date" min="1900-01-01" max="2200-12-31" value={form.wedding_date}
            onChange={(e) => edit({ wedding_date: e.target.value })} />
        </label>
        <label>
          Newspaper title <small>Optional</small>
          <input maxLength={60} value={form.publication} placeholder={suggestedTitle(form)}
            onChange={(e) => edit({ publication: e.target.value })} />
        </label>
        <label>
          Venue <small>Optional</small>
          <input maxLength={64} value={form.venue} placeholder="Venue or city"
            onChange={(e) => edit({ venue: e.target.value })} />
        </label>
        <label>
          Opening story <small>Optional</small>
          <textarea maxLength={280} rows={3} value={form.opening} placeholder="We met at a friend's barbecue in 2019…"
            onChange={(e) => edit({ opening: e.target.value })} />
        </label>
      </fieldset>
      <button className="btn red" disabled={busy}>
        {busy ? "Saving…" : "Save details"}
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}

function CoverPhoto({ photo, editor, refresh }: { photo?: string; editor: string; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setNotice("");
    try {
      const body = new FormData();
      body.set("cover", await preparePhoto(file), "cover.jpg");
      body.set("crop", "50");
      const response = await fetch("/api/rehearsal/cover", {
        method: "POST",
        headers: { Authorization: "Bearer " + editor },
        body,
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error ?? "Could not save your cover photo. Try again.");
      }
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your cover photo. Try again.");
      setBusy(false);
    }
  }
  return (
    <div className="cover-photo" data-tour="cover">
      <h3>Cover photo</h3>
      <p>The first photo in your newspaper. Guests can see it on their page too.</p>
      {photo && <img src={photo} alt="Your cover photo" />}
      <label className="upload">
        <span className="link">{busy ? "Saving…" : photo ? "Change cover photo" : "Add a cover photo"}</span>
        <input
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {notice && <p role="alert">{notice}</p>}
    </div>
  );
}
