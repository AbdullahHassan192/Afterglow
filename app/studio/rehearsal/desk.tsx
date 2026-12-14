"use client";

import Link from "next/link";
import { del, get } from "idb-keyval";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { InviteCard } from "../../guest/invite";
import { ScreenControls, screenRequest, StoryInbox } from "../../guest/inbox";
import { joinPath, readerPath, screenPath } from "../../guest/shared";
import { useInbox } from "../../guest/use-inbox";
import Keepsake from "../../keepsake/preview";
import { HostComposer } from "../../playground";
import { editionPrice } from "../../checkout/offer";
import { Album } from "../album";
import { EmailLinkProblem, SignIn, useHost } from "../auth";
import { DownloadPhotos } from "../download-photos";
import { HostGame } from "../game";
import { rehearsalKey, type RehearsalDeskData, type RehearsalLink } from "../rehearsal";
import { db } from "../supabase";
import { couple, dateLine, title } from "../wedding";

const tabs = ["Invitations & games", "Review photos & notes", "Projector", "Newspaper & album"] as const;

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
  const [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const claiming = useRef(false);
  const upgrade = useRef<HTMLDialogElement>(null);
  const { host, emailLink } = useHost();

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
            : "Open the rehearsal in the browser where you started it, or create a wedding to begin."}
        </p>
        <Link href="/studio/new" className="btn red">
          Create a wedding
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
  const approved = inbox.stories.filter((story) => story.status === "approved");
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
      <header className="workspace-head">
        <div>
          <h1>{names}</h1>
          <p>Free rehearsal. Links expire {new Date(link.expiresAt).toLocaleString()}.</p>
        </div>
        <button
          className="btn red"
          disabled={busy}
          onClick={() => (host ? void claim() : upgrade.current?.showModal())}
        >
          {busy ? "Opening checkout..." : "Get the wedding edition for " + editionPrice}
        </button>
        <nav aria-label="Rehearsal tools">
          {tabs.map((name) => (
            <button
              key={name}
              aria-pressed={name === tab}
              onClick={() => {
                setTab(name);
                setNotice("");
              }}
            >
              {name}
            </button>
          ))}
        </nav>
      </header>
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
        {tab === tabs[0] && (
          <div className="reception-grid">
            <div>
              <h2>Invite your guests</h2>
              <p>
                Scan the QR code or open the guest page in a separate tab. This rehearsal accepts five photos and
                three notes.
              </p>
              <InviteCard token={room.join_token} names={names} mode="Rehearsal" />
              <Welcome
                key={wedding.id}
                welcome={wedding.editor_note}
                opening={wedding.opening_story}
                save={update}
              />
            </div>
            <aside>
              <HostGame
                key={room.id}
                room={room}
                partners={partners}
                refresh={refresh}
                saveQuestions={(questions) => send("/api/rehearsal", link.editor, { action: "game", questions })}
              />
            </aside>
          </div>
        )}
        {tab === tabs[1] && (
          <div className="reception-grid">
            <StoryInbox
              stories={inbox.stories}
              capacity={inbox.capacity}
              noteCapacity={inbox.noteCapacity}
              refresh={refresh}
              moderate={(edit) => update(edit, "/api/demo")}
            />
            <aside>
              <h3>Guest submissions</h3>
              <p>
                {room.open
                  ? "Guests can send photos, leave a note and vote."
                  : "Submissions and voting are paused."}
              </p>
              <button
                className="link"
                onClick={() => void saveSetting({ action: "submissions", open: !room.open })}
              >
                {room.open ? "Pause submissions" : "Resume submissions"}
              </button>
              <p>
                <a className="link" href={joinPath(room.join_token)} target="_blank" rel="noreferrer">
                  Open guest page
                </a>
              </p>
            </aside>
          </div>
        )}
        {tab === tabs[2] && (
          <div className="reception-grid">
            <div>
              <h2>Projector preview</h2>
              <p>Open the venue screen on another display to see new approvals appear.</p>
              <div className="venue-monitor">
                <iframe title="Rehearsal venue preview" allowFullScreen src={screenPath(room.reader_token)} />
              </div>
            </div>
            <aside>
              <ScreenControls inbox={inbox} update={(change) => update(screenRequest(change), "/api/demo")} />
              <div className="wedding-tools">
                <label>
                  Slide duration
                  <select
                    value={room.screen_interval ?? 12}
                    onChange={(event) => void saveSetting({ action: "timing", seconds: +event.target.value })}
                  >
                    {[5, 8, 12, 20, 30, 45, 60].map((seconds) => (
                      <option value={seconds} key={seconds}>
                        {seconds} seconds
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  On screen now
                  <select
                    value={room.screen_scene ?? "stories"}
                    onChange={(event) => void saveSetting({ action: "scene", scene: event.target.value })}
                  >
                    <option value="stories">Photos</option>
                    <option value="join">Guest QR code</option>
                    <option value="intermission">Intermission</option>
                  </select>
                </label>
              </div>
            </aside>
          </div>
        )}
        {tab === tabs[3] && (
          <div className="reception-grid">
            <div>
              <h2>Your wedding collection</h2>
              <Album room={room} stories={inbox.stories} partners={partners} />
              <DownloadPhotos weddingId={wedding.id} editorToken={link.editor} />
            </div>
            <aside>
              <h3>Your newspaper</h3>
              <p>
                The online newspaper has your opening story and approved photos. The A4 proof also includes
                approved notes and game results.
              </p>
              <p>
                <a className="link" href={paper} target="_blank" rel="noreferrer">
                  Read the online newspaper
                </a>
              </p>
              <Keepsake
                editorToken={link.editor}
                stories={approved.filter((story) => !story.isMessage)}
                partners={partners}
                trigger="Preview and download PDF"
              />
              <p>Choose a layout for each page and draft stories with AI.</p>
              <HostComposer
                pub={{
                  title: title(wedding),
                  date: dateLine(wedding.wedding_date),
                  room: room.id,
                  proof: true,
                  editorToken: link.editor,
                }}
                entries={[
                  ...(wedding.cover_path || wedding.opening_story
                    ? [
                        {
                          id: "opening",
                          headline: names,
                          caption: wedding.opening_story,
                          byline: "",
                          crop: wedding.crop,
                          photo: wedding.cover_path ? "/api" + paper + "/photo/opening" : undefined,
                        },
                      ]
                    : []),
                  ...approved,
                  ...(room.questions ?? []).map((question) => {
                    const [first, second] = room.tallies?.[question.id] ?? [0, 0];
                    return {
                      id: question.id,
                      headline: question.prompt,
                      caption:
                        partners[0] +
                        " got " +
                        first +
                        " votes. " +
                        partners[1] +
                        " got " +
                        second +
                        ". We picked " +
                        partners[question.answer === "first" ? 0 : 1] +
                        ".",
                      byline: "Guest vote",
                    };
                  }),
                ]}
              />
            </aside>
          </div>
        )}
      </section>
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

function Welcome({
  welcome,
  opening,
  save,
}: {
  welcome: string;
  opening: string;
  save: (body: object) => Promise<void>;
}) {
  const [note, setNote] = useState(welcome);
  const [story, setStory] = useState(opening);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await save({ action: "welcome", note, opening: story });
      setNotice("Guest welcome and opening story saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your changes.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="wedding-tools settings" onSubmit={submit}>
      <h3>What guests see</h3>
      <label>
        Guest welcome
        <textarea maxLength={155} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <label>
        Opening story
        <textarea maxLength={280} rows={3} value={story} onChange={(event) => setStory(event.target.value)} />
      </label>
      <button className="btn" disabled={busy}>
        Save welcome and story
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}
