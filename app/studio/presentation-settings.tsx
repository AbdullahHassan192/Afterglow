"use client";

import { useState, type FormEvent } from "react";
import {
  defaultGuest,
  defaultProjector,
  type GuestAppearance,
  type ProjectorAppearance,
} from "../guest/presentation";
import { editions, imagePath } from "../editions";
import { Gallery } from "../wall";

function useSettings<T extends object>(
  defaults: T,
  value: Partial<T> | undefined,
  save: (value: T) => Promise<void>,
) {
  const [draft, setDraft] = useState(() => ({ ...defaults, ...value }));
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const change = <K extends keyof T>(key: K, value: T[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setStatus("");
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await save(draft);
      setStatus("Changes saved.");
    } catch {
      setStatus("Could not save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return { draft, change, submit, busy, status };
}

export function GuestSettings({
  value,
  save,
  guestUrl,
  title,
  names,
  date,
  cover,
}: {
  value?: Partial<GuestAppearance>;
  save: (value: GuestAppearance) => Promise<void>;
  guestUrl: string;
  title: string;
  names: string;
  date: string;
  cover?: string;
}) {
  const { draft, change, submit, busy, status } = useSettings(defaultGuest, value, save);
  return (
    <section className="reception-grid advanced-guest">
      <form className="settings presentation-form" onSubmit={submit}>
        <h2>Guest page</h2>
        <p>Choose what guests see when they scan your QR code.</p>
        <label>
          Theme
          <select
            value={draft.theme}
            onChange={(e) => change("theme", e.target.value as GuestAppearance["theme"])}
          >
            <option value="paper">Newsprint</option>
            <option value="garden">Garden</option>
            <option value="evening">Evening</option>
          </select>
        </label>
        <label>
          Accent color
          <input type="color" value={draft.accent} onChange={(e) => change("accent", e.target.value)} />
        </label>
        <label>
          Photo section title
          <input
            maxLength={60}
            value={draft.photoTitle}
            placeholder="Share a photo"
            onChange={(e) => change("photoTitle", e.target.value)}
          />
        </label>
        <label>
          Thank-you message
          <textarea
            rows={3}
            maxLength={155}
            value={draft.thanks}
            placeholder="Thanks for sharing a photo with us."
            onChange={(e) => change("thanks", e.target.value)}
          />
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={draft.showCover}
            onChange={(e) => change("showCover", e.target.checked)}
          />{" "}
          Show cover photo
        </label>
        <label className="settings-check">
          <input type="checkbox" checked={draft.showDate} onChange={(e) => change("showDate", e.target.checked)} />{" "}
          Show wedding date
        </label>
        <button className="btn red" disabled={busy}>
          Save guest page
        </button>
        <p role="status">{status}</p>
      </form>
      <aside className="guest-preview-panel">
        <div
          className={"guest-theme guest-theme-" + draft.theme}
          style={{ "--guest-accent": draft.accent } as React.CSSProperties}
        >
          <div className="guest-heading">
            <h3>{title}</h3>
            <strong>{names}</strong>
            {draft.showDate && <p>{date}</p>}
          </div>
          {draft.showCover && cover && <img src={cover} alt="Wedding cover" className="guest-banner" />}
          <div className="preview-copy">
            <strong>{draft.photoTitle || "Share a photo"}</strong>
            <p>{draft.thanks || "Thanks for sharing a photo with us."}</p>
          </div>
        </div>
        <a className="link" href={guestUrl} target="_blank" rel="noreferrer">
          Open guest page
        </a>
      </aside>
    </section>
  );
}

const examples = editions.flatMap((edition) =>
  edition.stories.map((story) => ({
    id: story.photo,
    photo: imagePath(story.photo),
    headline: story.headline,
    caption: story.caption,
    byline: story.by,
    crop: story.y,
  })),
);

export function ProjectorSettings({
  value,
  save,
}: {
  value?: Partial<ProjectorAppearance>;
  save: (value: ProjectorAppearance) => Promise<void>;
}) {
  const { draft, change, submit, busy, status } = useSettings(defaultProjector, value, save);
  const numbers = [
    ["count", "Photos per slide", 1, 12],
    ["columns", "Columns", 1, 6],
    ["gap", "Space between photos", 0, 36],
    ["textSize", "Text size", 70, 160],
  ] as const;
  return (
    <form className="settings presentation-form projector-settings" onSubmit={submit}>
      <h3>Custom projector layout</h3>
      <label className="settings-check">
        <input type="checkbox" checked={draft.custom} onChange={(e) => change("custom", e.target.checked)} /> Use
        custom layout
      </label>
      {draft.custom && (
        <>
          <div className="projector-settings-preview">
            <Gallery layout="gallery" appearance={draft} stories={examples.slice(0, draft.count)} />
          </div>
          <div className="presentation-pair">
            {numbers.map(([key, label, min, max]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={draft[key]}
                  onChange={(e) => change(key, +e.target.value)}
                />
              </label>
            ))}
            <label>
              Background
              <input
                type="color"
                value={draft.background}
                onChange={(e) => change("background", e.target.value)}
              />
            </label>
            <label>
              Text color
              <input type="color" value={draft.ink} onChange={(e) => change("ink", e.target.value)} />
            </label>
            <label>
              Photo fit
              <select
                value={draft.fit}
                onChange={(e) => change("fit", e.target.value as ProjectorAppearance["fit"])}
              >
                <option value="cover">Fill the frame</option>
                <option value="contain">Show the whole photo</option>
              </select>
            </label>
            <label>
              Headlines
              <select
                value={draft.text}
                onChange={(e) => change("text", e.target.value as ProjectorAppearance["text"])}
              >
                <option value="overlay">Over the photo</option>
                <option value="below">Below the photo</option>
                <option value="hidden">Hide text</option>
              </select>
            </label>
            <label>
              QR position
              <select value={draft.qr} onChange={(e) => change("qr", e.target.value as ProjectorAppearance["qr"])}>
                <option value="right">Right</option>
                <option value="left">Left</option>
                <option value="hidden">Hidden during slides</option>
              </select>
            </label>
          </div>
          {(
            [
              ["captions", "Show captions"],
              ["bylines", "Show names"],
              ["masthead", "Show masthead"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="settings-check">
              <input type="checkbox" checked={draft[key]} onChange={(e) => change(key, e.target.checked)} />{" "}
              {label}
            </label>
          ))}
        </>
      )}
      <button className="btn" disabled={busy}>
        Save projector layout
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
