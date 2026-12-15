"use client";

import { DateField } from "../date-field";
import Image from "next/image";
import Link from "next/link";
import { del, get, set } from "idb-keyval";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { newId } from "../guest/shared";
import { rehearsalKey, type RehearsalLink } from "./rehearsal";
import { dateLine, preparePhoto, suggestedTitle } from "./wedding";

// Kept between attempts so a retried request reuses the same rehearsal instead of starting a second one.
const pendingKey = "afterglow:rehearsal-start";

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
  // Their own front-page photo, chosen on this page. Without one the newspaper starts with a sample.
  const [cover, setCover] = useState<{ photo: Blob; url: string }>();
  const [coverError, setCoverError] = useState("");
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
      if (cover) body.set("cover", cover.photo, "cover.jpg");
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
          <div className="date-wrap">
            <DateField
              id={ids.date}
              label={<>Wedding date <small>(optional)</small></>}
              placeholder="Not set yet"
              optional
              value={date}
              invalid={!!errors.wedding_date}
              describedBy={describedBy("wedding_date", ids.date) ?? ids.date + "-hint"}
              onChange={(value) => { setDate(value); setErrors({ ...errors, wedding_date: undefined }); }}
            />
            {error("wedding_date", ids.date) ?? (
              <small id={ids.date + "-hint"}>Not set yet? Leave it blank. You can set it when you go live.</small>
            )}
          </div>
          <label>
            Newspaper title <small>(optional)</small>
            <input maxLength={60} value={publication}
              placeholder={suggestedTitle({ partner_one: one || "Emma", partner_two: two || "James" })}
              onChange={(e) => setPublication(e.target.value)} />
          </label>
        </fieldset>
        {failure && <p role="alert">{failure}</p>}
        <button className="btn" disabled={busy}>{busy ? "Starting your rehearsal…" : "Start a rehearsal"}</button>
        <small>Your rehearsal stays open for 24 hours. Sign in when you go live.</small>
      </form>
      </div>
      <Preview
        one={one.trim()}
        two={two.trim()}
        date={date}
        publication={publication.trim()}
        photo={cover?.url}
        error={coverError}
        disabled={busy}
        choose={async (file) => {
          setCoverError("");
          try {
            const photo = await preparePhoto(file);
            setCover((current) => {
              if (current) URL.revokeObjectURL(current.url);
              return { photo, url: URL.createObjectURL(photo) };
            });
          } catch (error) {
            setCoverError(error instanceof Error ? error.message : "We couldn't use this photo. Try another one.");
          }
        }}
        reset={() =>
          setCover((current) => {
            if (current) URL.revokeObjectURL(current.url);
            return undefined;
          })
        }
      />
    </section>
  );
}

// The front page of their newspaper, filling in as they type. The photo can be swapped for their own.
function Preview({
  one,
  two,
  date,
  publication,
  photo,
  error,
  disabled,
  choose,
  reset,
}: {
  one: string;
  two: string;
  date: string;
  publication: string;
  photo?: string;
  error: string;
  disabled: boolean;
  choose: (file: File) => void;
  reset: () => void;
}) {
  const names = { partner_one: one || "Emma", partner_two: two || "James" };
  const couple = names.partner_one + " & " + names.partner_two;
  const input = useId();
  return (
    <figure className="new-rehearsal-preview" aria-label="A preview of your newspaper's front page">
      <div className="mini-paper">
        <strong className="mini-masthead" aria-hidden="true">{publication || suggestedTitle(names)}</strong>
        <div className="mini-dateline" aria-hidden="true">
          <span>Wedding day</span>
          <span>{date ? dateLine(date) : "Your wedding date"}</span>
        </div>
        <div className="mini-photo">
          {photo ? (
            // A local preview of the photo they just picked, so next/image has nothing to optimize.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Your cover photo" />
          ) : (
            <Image src="/weddings/sample/exit-confetti.webp" alt="" width={420} height={280}
              sizes="(max-width: 900px) 80vw, 340px" loading="eager" />
          )}
          <label htmlFor={input} className="mini-photo-pick" aria-disabled={disabled || undefined}>
            {photo ? "Change photo" : "Use your own photo"}
          </label>
          <input id={input} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) choose(file);
            }} />
        </div>
        <b className="mini-headline" aria-hidden="true">{couple} tie the knot</b>
        <p aria-hidden="true">Photos and notes from your guests fill the pages inside.</p>
      </div>
      {error && <p className="mini-photo-error" role="alert">{error}</p>}
      <figcaption>
        {photo ? (
          <>
            Your photo goes on the front page.{" "}
            <button type="button" className="link" disabled={disabled} onClick={reset}>Use the sample photo</button>
          </>
        ) : (
          "Your newspaper’s front page. Add a photo of the two of you, or keep the sample for now."
        )}
      </figcaption>
    </figure>
  );
}
