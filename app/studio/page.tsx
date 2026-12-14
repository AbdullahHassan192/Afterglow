"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmailLinkProblem, SignIn, useHost } from "./auth";
import { del, get } from "idb-keyval";
import { rehearsalKey, type RehearsalLink } from "./rehearsal";
import type { Draft } from "./wedding";
import { db, listWeddings, retireData } from "./supabase";
import { couple, dateLine, title } from "./wedding";

export default function Library() {
  const { host, emailLink } = useHost();
  if (host === undefined || emailLink === undefined) return <p className="notice">Opening your weddings…</p>;
  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (!host)
    return (
      <div className="library">
        <SignIn />
        <ResumeRehearsal />
        <LocalDraft />
      </div>
    );
  return <Papers owner={host.id} key={host.id} email={host.email} />;
}

function ResumeRehearsal() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    void get<RehearsalLink>(rehearsalKey).then(link => setActive(!!link && Date.parse(link.expiresAt)>Date.now())).catch(() => {});
  }, []);
  return active ? <p><Link className="link" href="/studio/rehearsal">Resume your rehearsal</Link></p> : null;
}

function LocalDraft({ owner }: { owner?: string }) {
  const [draft, setDraft] = useState<Draft>();
  const key = owner ? "guestpaper:" + owner + ":new" : "guestpaper:new";
  useEffect(() => {
    get<Draft>(key)
      .then(setDraft)
      .catch(() => {});
  }, [key]);
  if (!draft) return null;
  return (
    <section className="local-draft">
      <small>On this device</small>
      <h2>{couple(draft) || "Untitled wedding"}</h2>
      <p>{dateLine(draft.wedding_date)}</p>
      <Link className="link" href="/studio/new">
        Resume draft
      </Link>
      <button
        className="link"
        onClick={async () => {
          if (confirm("Discard the unsaved draft on this device and start over?")) {
            await del(key);
            location.assign("/studio/new");
          }
        }}
      >
        Start over
      </button>
    </section>
  );
}

function Papers({ email, owner }: { email?: string; owner: string }) {
  const [papers, setPapers] = useState<Awaited<ReturnType<typeof listWeddings>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    listWeddings()
      .then(setPapers)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <section className="library">
      <h1>My weddings</h1>
      <div className="account">
        <span>{email}</span>
        <button
          className="link"
          onClick={async () => {
            const { error } = await db!.auth.signOut({ scope: "local" });
            if (error) setError("We couldn't sign you out. Try again.");
          }}
        >
          Sign out
        </button>
      </div>
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="link" onClick={() => location.reload()}>
            Reload
          </button>
        </p>
      )}
      {!papers && !error && <p>Loading weddings…</p>}
      <LocalDraft owner={owner} />
      {papers?.map((w) => {
        const room = Array.isArray(w.guest_rooms) ? w.guest_rooms[0] : w.guest_rooms;
        // Sample content never counts as guest activity.
        const stories = (room?.guest_stories ?? []).filter((s: { sample?: boolean }) => !s.sample);
        const pending = stories.filter((s: { status: string }) => s.status === "pending").length;
        const photoCount = stories.filter((story: {photo_path?: string | null}) => story.photo_path !== null).length;
        const capacity = room?.capacity ?? 5;
        const full = room?.note_capacity
          ? photoCount >= capacity && stories.length - photoCount >= room.note_capacity
          : stories.length >= capacity;
        const path = "/studio/" + w.id;
        return (
          <article key={w.id} className="issue">
            {w.thumbnail ? (
              <img src={w.thumbnail} alt="" />
            ) : (
              <div className="issue-initial">
                {w.partner_one[0]} & {w.partner_two[0]}
              </div>
            )}
            <div>
              <strong>{couple(w)}</strong>
              <p>
                {title(w)} · {dateLine(w.wedding_date)}
              </p>
              <small>
                {!room
                  ? "Draft"
                  : !room.open
                    ? "Paused"
                    : full
                      ? "Submissions full"
                      : room.capacity === 200
                        ? "Live"
                        : "Rehearsal open"}
                {w.updated_at && " · Saved " + new Date(w.updated_at).toLocaleDateString()}
              </small>
              <div className="issue-links-row">
                <Link className="link" href={room ? path + "#inbox" : path}>
                  Open wedding
                </Link>
                {room && (
                  <Link className="link" href={path + "#inbox"}>
                    Review photos &amp; notes ({pending})
                  </Link>
                )}
                <Link className="link" href={path + "#invite"}>
                  Invitations &amp; games
                </Link>
                <Link className="link" href={path + "#print"}>
                  Newspaper &amp; album
                </Link>
                <button
                  className="link"
                  onClick={async () => {
                    if (
                      !confirm(
                        "Permanently delete " +
                          couple(w) +
                          " and all their photos, stories and links? This cannot be undone.",
                      )
                    )
                      return;
                    try {
                      const result = await retireData(w.id, "delete");
                      await del("guestpaper:" + owner + ":" + w.id).catch(() => {});
                      setPapers((list) => list?.filter((row) => row.id !== w.id));
                      if (result.pending) setError("Wedding removed. Photo cleanup is pending.");
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        );
      })}
      {papers?.length === 0 && <p>Create a wedding to collect photos, review stories and print your newspaper.</p>}
    </section>
  );
}
