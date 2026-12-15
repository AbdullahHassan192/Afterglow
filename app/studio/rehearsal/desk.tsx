"use client";

import Link from "next/link";
import { del, get } from "idb-keyval";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmailLinkProblem, SignIn, useHost } from "../auth";
import { rehearsalKey, type RehearsalLink } from "../rehearsal";
import { viewFromHash, type StudioView } from "../sections";
import { Studio } from "../studio";
import { goLiveLabel, useStudioView } from "../studio-chrome";
import { useRehearsalSource } from "../studio-data";
import { samplesVisible } from "../../guest/shared";
import { db } from "../supabase";
import { Tour } from "../tour/tour";

// A rehearsal started without an account, opened in the browser that started it.
export default function RehearsalDesk() {
  const [link, setLink] = useState<RehearsalLink | null>();
  const [expired, setExpired] = useState(false);
  // A rehearsal opens on the table card and its QR code: something to try, not a form to fill.
  const [view, go] = useStudioView("card", viewFromHash);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const claiming = useRef(false);
  const upgrade = useRef<HTMLDialogElement>(null);
  const { host, emailLink } = useHost();
  const open = useCallback((next: StudioView) => go(next), [go]);

  useEffect(() => {
    void get<RehearsalLink>(rehearsalKey)
      .then((saved) => setLink(saved ?? null))
      .catch(() => setLink(null));
  }, []);
  const gone = useCallback(() => setExpired(true), []);
  const source = useRehearsalSource(expired ? null : link, gone);
  const { data, error, refresh } = source;

  // Going live keeps the rehearsal: it moves into the couple's account, then checkout opens.
  const claim = useCallback(async () => {
    if (!link || claiming.current) return;
    claiming.current = true;
    setBusy(true);
    setNotice("");
    try {
      const token = (await db?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Sign in to keep your rehearsal and open checkout.");
      const response = await fetch("/api/rehearsal", {
        method: "PUT",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ weddingId: link.weddingId, editor: link.editor }),
      });
      if (!response.ok)
        throw new Error((await response.json().catch(() => null))?.error ?? "Could not open checkout. Try again.");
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

  // Go live on /pricing links here with ?go-live: once the rehearsal and sign-in state have loaded,
  // continue straight to signing in or checkout, as the Go live button in the studio does.
  const ready = !!data && host !== undefined;
  useEffect(() => {
    if (!ready || !new URLSearchParams(location.search).has("go-live")) return;
    history.replaceState(null, "", location.pathname + location.hash);
    if (host) void claim();
    else upgrade.current?.showModal();
  }, [ready, host, claim]);

  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (link === undefined || (!data && !error && link && !expired))
    return <p className="notice">Opening your rehearsal…</p>;
  if (!link || expired)
    return (
      <section className="library">
        <h1>{expired ? "This rehearsal has ended" : "Start a rehearsal"}</h1>
        <p>
          {expired
            ? "Rehearsal links work for 24 hours. Start a new rehearsal to get a new table card."
            : "Open the rehearsal in the browser where you started it, or start a new one."}
        </p>
        <Link href="/studio/new" className="btn">
          Start a rehearsal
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

  const goLive = () => (host ? void claim() : upgrade.current?.showModal());
  return (
    <Studio
      source={{ ...source, data }}
      view={view}
      go={open}
      expiresAt={link.expiresAt}
      goLive={goLive}
      busy={busy}
      guide={
        <Tour
          weddingId={data.wedding.id}
          roomId={data.room!.id}
          wedding={data.wedding}
          questions={data.room?.questions ?? []}
          stories={data.inbox?.stories ?? []}
          show={open}
          goLive={goLive}
          goLiveLabel={busy ? "Opening checkout…" : goLiveLabel}
          samples={{ on: !!data.room && samplesVisible(data.room, data.wedding.wedding_date), set: source.actions.samples }}
        />
      }
    >
      {notice && !upgrade.current?.open && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}
      <dialog ref={upgrade} className="auth-dialog" aria-labelledby="sign-title">
        <button className="close" aria-label="Close" onClick={() => upgrade.current?.close()}>
          ×
        </button>
        <SignIn draftId={link.weddingId} onVerified={() => void claim()} />
        {notice && <p role="alert">{notice}</p>}
      </dialog>
    </Studio>
  );
}
