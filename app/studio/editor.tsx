"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { track } from "../analytics/browser";
import { weddingEdition } from "../checkout/offer";
import { samplesVisible } from "../guest/shared";
import { EmailLinkProblem, SignIn, useHost } from "./auth";
import NewRehearsal from "./new-rehearsal";
import { viewFromHash } from "./sections";
import { Studio } from "./studio";
import { CopyLink, useStudioView } from "./studio-chrome";
import { isLive, studioAnalytics, useAccountSource, type StudioData, type StudioRoom } from "./studio-data";
import { db, retireData } from "./supabase";
import { WeddingTools } from "./wedding-tools";
import { confirmAction } from "../ui/confirm";
import { Toggle } from "../ui/controls";
import type { GuestRoom } from "../guest/shared";

export default function Editor({ id }: { id: string }) {
  const { host, emailLink } = useHost();
  // Every new wedding starts as a rehearsal. Signing in happens when the couple goes live.
  if (id === "new" && !(emailLink && "problem" in emailLink)) return <NewRehearsal />;
  if (host === undefined || emailLink === undefined) return <p className="notice">Opening your wedding…</p>;
  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (!host)
    return (
      <div className="library">
        <SignIn />
      </div>
    );
  return <AccountStudio key={host.id} weddingId={id} owner={host.id} />;
}

type LinkAction = "create" | "pause" | "resume" | "replace" | "rotate" | "helper" | "revoke";

// A wedding in the couple's account: a rehearsal they kept by signing in, or a live wedding.
function AccountStudio({ weddingId, owner }: { weddingId: string; owner: string }) {
  const source = useAccountSource(weddingId, owner);
  const { data, error, refresh } = source;
  const [view, go, setView] = useStudioView("details", viewFromHash);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  // A live wedding opens on the reception unless the address asks for another view.
  const opened = useRef(false);
  useEffect(() => {
    if (!data || opened.current) return;
    opened.current = true;
    if (isLive(data) && !viewFromHash(location.hash)) setView("reception");
  }, [data, setView]);

  if (!data)
    return (
      <div className="notice">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Link href="/studio" className="link">
              Back to my weddings
            </Link>{" "}
            <button className="btn secondary small" onClick={() => void refresh()}>
              Try again
            </button>
          </>
        ) : (
          "Opening your wedding…"
        )}
      </div>
    );

  const analytics = studioAnalytics(data, "invite");
  const room = data.room;
  const live = isLive(data);

  async function manage(action: LinkAction) {
    const confirmations: Partial<Record<LinkAction, Parameters<typeof confirmAction>[0]>> = {
      rotate: {
        title: "Replace every link?",
        message: "Previous table cards, review links, newspaper and projector links will stop working.",
        confirm: "Replace all links",
      },
      revoke: { title: "Stop sharing the review queue?", message: "Your helper's link will stop working.", confirm: "Revoke access" },
      replace: {
        title: "Replace the guest link?",
        message: "The previous link and QR code will stop working. Reprint your table cards afterwards.",
        confirm: "Replace guest link",
      },
    };
    const question = confirmations[action];
    if (question && !(await confirmAction(question))) return;
    setBusy(true);
    setStatus("");
    try {
      const { data: updated, error } = await db!.rpc("manage_rehearsal", { p_wedding: weddingId, p_action: action });
      if (error || !updated) throw error ?? new Error();
      if (action === "create" && !room)
        track("rehearsal_created", { ...analytics, room_id: updated.id, capacity_limit: updated.capacity ?? 5 }, { once: updated.id });
      await refresh();
      if (action === "create") go("card");
    } catch {
      setStatus("Couldn't update the guest link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function retire(action: "story" | "reset", story?: string) {
    setBusy(true);
    setStatus("");
    try {
      const result = await retireData(weddingId, action, story);
      await refresh();
      setStatus(
        result.pending
          ? "Access removed. Photo cleanup is pending."
          : action === "story"
            ? "Deleted."
            : "Your new rehearsal is ready.",
      );
    } catch (e) {
      setStatus("Couldn't complete that change. Refresh and try again.");
      if (action === "story") throw e;
    } finally {
      setBusy(false);
    }
  }

  function goLive() {
    track("edition_upgrade_clicked", { ...analytics, surface: "studio", placement: "studio", offer_code: weddingEdition.code,
      amount_minor: weddingEdition.amount, currency: weddingEdition.currency });
    location.assign("/checkout?wedding=" + weddingId);
  }

  const linkTools = room && {
    card: (
      <details className="manage-links">
        <summary>Replace links{!live && " or reset rehearsal"}</summary>
        <p>
          Replacing the guest link keeps your photos and notes. Existing newspaper and projector links will show the new
          table card.
        </p>
        <button className="btn secondary small" disabled={busy} onClick={() => void manage("replace")}>
          Replace guest link
        </button>
        <button className="btn secondary small" disabled={busy} onClick={() => void manage("rotate")}>
          Replace all links
        </button>
        {!live && (
          <button
            className="btn danger small"
            disabled={busy}
            onClick={async () => {
              if (
                await confirmAction({
                  title: "Reset the rehearsal?",
                  message: "All rehearsal photos and notes will be deleted and every link replaced. Your wedding details stay saved.",
                  confirm: "Reset rehearsal",
                })
              )
                void retire("reset");
            }}
          >
            Reset rehearsal
          </button>
        )}
      </details>
    ),
    review: (
      <details className="manage-links">
        <summary>Ask a friend to review</summary>
        <p>
          Your helper can see every photo and note, edit them and control the projector. They can also turn automatic
          approval on or off.
        </p>
        {room.helper_token ? (
          <>
            <CopyLink path={"/review#" + room.helper_token} label="Copy private review link" analytics={analytics} action="copy_moderator" />
            <button className="btn danger small" disabled={busy} onClick={() => void manage("revoke")}>
              Revoke access
            </button>
          </>
        ) : (
          <button className="btn secondary small" disabled={busy} onClick={() => void manage("helper")}>
            Create private review link
          </button>
        )}
      </details>
    ),
    invitation: <WeddingTools key={room.join_token} room={room as GuestRoom} kind="invitation" refresh={refresh} />,
  };

  return (
    <Studio
      source={{ ...source, data }}
      view={view}
      go={go}
      goLive={goLive}
      busy={busy}
      linkTools={linkTools || undefined}
      erase={(id) => retire("story", id)}
      sampleSwitch={live && room && <SampleContentSwitch data={data} room={room} refresh={refresh} />}
      noRoom={
        <div className="start-rehearsal">
          <h2>Try it with a friend</h2>
          <p>
            Make a table card for yourself or a friend. Send a photo from a phone, then approve it under Reception. A
            rehearsal includes five photos and three notes.
          </p>
          <button className="btn" disabled={busy} onClick={() => void manage("create")}>
            Make a rehearsal table card
          </button>
        </div>
      }
    >
      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}
    </Studio>
  );
}

// Sample content helps a couple check their settings before guests arrive. It turns itself off for good
// when the first guest sends something, and it never shows after the wedding day starts.
function SampleContentSwitch({ data, room, refresh }: { data: StudioData; room: StudioRoom; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const weddingDate = data.wedding.wedding_date;
  const hasGuests = (data.inbox?.stories ?? []).some((story) => !story.sample);
  const dayOf = !!weddingDate && weddingDate <= new Date().toISOString().slice(0, 10);
  const locked = hasGuests || dayOf;
  const on = samplesVisible(room, weddingDate);
  async function change(show: boolean) {
    setBusy(true);
    setError("");
    try {
      const { data: changed, error } = await db!.rpc("set_sample_content", { p_room: room.id, p_show: show });
      if (error) throw error;
      if (!changed) setError("Sample content is off now that your wedding has started.");
      await refresh();
    } catch {
      setError("Couldn't change this setting. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sample-switch">
      <Toggle
        checked={on}
        disabled={busy || (locked && !on)}
        onChange={(show) => void change(show)}
        label="Show sample content"
        description="Preview your settings with example photos, notes and votes before guests arrive. Guests never see them."
      />
      {locked && !on && (
        <p className="sync">
          {hasGuests ? "Sample content is off now that guests are sending photos and notes." : "Sample content is off from your wedding day."}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
