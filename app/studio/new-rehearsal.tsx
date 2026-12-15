"use client";

import Image from "next/image";
import Link from "next/link";
import { del, get, set } from "idb-keyval";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { newId } from "../guest/shared";
import { rehearsalKey, type RehearsalLink } from "./rehearsal";
import { dateLine, suggestedTitle } from "./wedding";

// Kept between attempts so a retried request reuses the same rehearsal instead of starting a second one.
const pendingKey = "guestpaper:rehearsal-start";

type Field = "partner_one" | "partner_two" | "wedding_date";

// The demo starts here: only what the newspaper needs to say whose wedding it is. Everything else is set up
// inside the studio, with sample content already in place.
export default function NewRehearsal() {
  const [one, setOne] = useState("");
  const [two, setTwo] = useState("");
  const [date, setDate] = useState("");
  const [publication, setPublication] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<RehearsalLink>();
  const starting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const [autoStart, setAutoStart] = useState(false);
  const ids = { one: useId(), two: useId(), date: useId(), names: useId() };

  useEffect(() => {
    void get<RehearsalLink>(rehearsalKey)
      .then((saved) => {
        if (saved && Date.parse(saved.expiresAt) > Date.now()) setExisting(saved);
      })
      .catch(() => {});
  }, []);

  // The homepage sends ?one=&two= so nobody types their names twice. With both, the rehearsal starts straight away.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const [first, second] = [params.get("one"), params.get("two")].map((name) => name?.trim().slice(0, 36) ?? "");
    if (!first && !second) return;
    setOne(first);
    setTwo(second);
    history.replaceState(history.state, "", location.pathname);
    if (first && second) setAutoStart(true);
  }, []);
  useEffect(() => {
    if (autoStart) form.current?.requestSubmit();
  }, [autoStart]);

  function check() {
    const next: typeof errors = {};
    if (!one.trim() || !two.trim()) {
      const message = "Add both names to start.";
      if (!one.trim()) next.partner_one = message;
      if (!two.trim()) next.partner_two = message;
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) next.wedding_date = "Choose a date from the calendar, or leave it blank.";
    setErrors(next);
    const first = (["partner_one", "partner_two", "wedding_date"] as const).find((field) => next[field]);
    if (first) document.getElementById({ partner_one: ids.one, partner_two: ids.two, wedding_date: ids.date }[first])?.focus();
    return !first;
  }

  async function start(event: FormEvent) {
    event.preventDefault();
    if (starting.current || !check()) return;
    starting.current = true;
    setBusy(true);
    setFailure("");
    try {
      const pending = (await get<{ id: string; editor: string }>(pendingKey).catch(() => undefined)) ?? { id: newId(), editor: newId() };
      await set(pendingKey, pending).catch(() => {});
      const body = new FormData();
      body.set("id", pending.id);
      body.set("partner_one", one.trim());
      body.set("partner_two", two.trim());
      body.set("wedding_date", date);
      body.set("publication", publication.trim());
      for (const key of ["venue", "opening_story", "editor_note"]) body.set(key, "");
      body.set("crop", "50");
      const response = await fetch("/api/rehearsal", {
        method: "POST",
        headers: { Authorization: "Bearer " + pending.editor },
        body,
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await set(rehearsalKey, { ...result, editor: pending.editor });
      await del(pendingKey).catch(() => {});
      location.assign("/studio/rehearsal");
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : "Could not start your rehearsal. Try again.");
      starting.current = false;
      setBusy(false);
    }
  }

  const error = (field: Field, id: string) =>
    errors[field] ? <small className="field-error" id={id + "-error"}>{errors[field]}</small> : null;
  const describedBy = (field: Field, id: string) => (errors[field] ? id + "-error" : undefined);

  return (
    <section className="new-rehearsal">
      <div className="new-rehearsal-form">
      <h1>Whose wedding?</h1>
      <p className="sync">
        Free, no account. We&rsquo;ll set up a rehearsal with sample photos so you can see how the night works.
      </p>
      {existing && (
        <p className="resume">
          You have a rehearsal in progress. <Link className="link" href="/studio/rehearsal">Resume it</Link>, or start
          a new one below to replace it on this device.
        </p>
      )}
      <form ref={form} className="settings" onSubmit={start} noValidate>
        <fieldset disabled={busy}>
          <div className="pair" role="group" aria-labelledby={ids.names}>
            <span id={ids.names} className="sr-only">Your names</span>
            <label htmlFor={ids.one}>
              First partner
              <input id={ids.one} maxLength={36} value={one} placeholder="Emma" autoComplete="given-name"
                aria-invalid={!!errors.partner_one} aria-describedby={describedBy("partner_one", ids.one)}
                onChange={(e) => { setOne(e.target.value); setErrors({ ...errors, partner_one: undefined }); }} />
              {error("partner_one", ids.one)}
            </label>
            <label htmlFor={ids.two}>
              Second partner
              <input id={ids.two} maxLength={36} value={two} placeholder="James" autoComplete="off"
                aria-invalid={!!errors.partner_two} aria-describedby={describedBy("partner_two", ids.two)}
                onChange={(e) => { setTwo(e.target.value); setErrors({ ...errors, partner_two: undefined }); }} />
              {error("partner_two", ids.two)}
            </label>
          </div>
          <label htmlFor={ids.date}>
            Wedding date <small>Optional</small>
            <input id={ids.date} type="date" min="1900-01-01" max="2200-12-31" value={date}
              aria-invalid={!!errors.wedding_date} aria-describedby={describedBy("wedding_date", ids.date) ?? ids.date + "-hint"}
              onChange={(e) => { setDate(e.target.value); setErrors({ ...errors, wedding_date: undefined }); }} />
            {error("wedding_date", ids.date) ?? (
              <small id={ids.date + "-hint"}>Not set yet? Leave it blank. You can set it when you go live.</small>
            )}
          </label>
          <label>
            Newspaper title <small>Optional</small>
            <input maxLength={60} value={publication}
              placeholder={suggestedTitle({ partner_one: one || "Emma", partner_two: two || "James" })}
              onChange={(e) => setPublication(e.target.value)} />
          </label>
        </fieldset>
        {failure && <p role="alert">{failure}</p>}
        <button className="btn" disabled={busy}>{busy ? "Starting your rehearsal…" : "Start my rehearsal"}</button>
        <small>Your rehearsal stays open for 24 hours. Sign in when you go live.</small>
      </form>
      </div>
      <Preview one={one.trim()} two={two.trim()} date={date} publication={publication.trim()} />
    </section>
  );
}

// The front page of their newspaper, filling in as they type.
function Preview({ one, two, date, publication }: { one: string; two: string; date: string; publication: string }) {
  const names = { partner_one: one || "Emma", partner_two: two || "James" };
  const couple = names.partner_one + " & " + names.partner_two;
  return (
    <figure className="new-rehearsal-preview" aria-label="A preview of your newspaper's front page">
      <div className="mini-paper" aria-hidden="true">
        <strong className="mini-masthead">{publication || suggestedTitle(names)}</strong>
        <div className="mini-dateline">
          <span>Wedding day</span>
          <span>{date ? dateLine(date) : "Your wedding date"}</span>
        </div>
        <Image src="/weddings/sample/exit-confetti.webp" alt="" width={420} height={280} sizes="(max-width: 900px) 80vw, 340px" loading="eager" />
        <b className="mini-headline">{couple} tie the knot</b>
        <p>Photos and notes from your guests fill the pages inside.</p>
      </div>
      <figcaption>Your newspaper&rsquo;s front page. You can change everything later.</figcaption>
    </figure>
  );
}
