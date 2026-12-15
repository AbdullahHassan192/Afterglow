"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  defaultGuest,
  defaultProjector,
  type GuestAppearance,
  type ProjectorAppearance,
} from "../guest/presentation";
import { Gallery } from "../wall";
import { Select } from "../ui/select";
import { ColorField } from "../ui/controls";
import "./projector-settings.css";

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
  addCover,
  welcome,
}: {
  // Opens Details, where the cover photo is added.
  addCover?: () => void;
  value?: Partial<GuestAppearance>;
  save: (value: GuestAppearance) => Promise<void>;
  guestUrl: string;
  title: string;
  names: string;
  date: string;
  cover?: string;
  // The welcome at the top of the guest page is saved with the wedding, not with these settings.
  welcome?: { value: string; save: (note: string) => Promise<void> };
}) {
  const [note, setNote] = useState(welcome?.value ?? "");
  const { draft, change, submit, busy, status } = useSettings(defaultGuest, value, async (settings) => {
    await Promise.all([save(settings), welcome && note !== welcome.value ? welcome.save(note) : undefined]);
  });
  return (
    <section className="reception-grid advanced-guest">
      <form className="settings presentation-form" onSubmit={submit} data-tour="welcome">
        <div className="guest-settings-head">
          <div>
            <h2>Guest page</h2>
            <p>Choose what guests see when they scan your QR code.</p>
          </div>
          <a className="btn secondary" href={guestUrl} target="_blank" rel="noreferrer">
            Open guest page
          </a>
        </div>
        {welcome && (
          <label>
            Guest welcome
            <textarea
              rows={2}
              maxLength={155}
              value={note}
              placeholder="Share your favorite moment from tonight. We'll print the best ones in our wedding newspaper!"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        )}
        <label>
          Theme
          <Select
            value={draft.theme}
            onChange={(e) => change("theme", e.target.value as GuestAppearance["theme"])}
          >
            <option value="paper">Newsprint</option>
            <option value="garden">Garden</option>
            <option value="evening">Evening</option>
          </Select>
        </label>
        <ColorField label="Accent color" value={draft.accent} onChange={(value) => change("accent", value)} />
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
          />
          Show cover photo
          {!cover && <small className="settings-hint">No cover photo yet</small>}
        </label>
        <label className="settings-check">
          <input type="checkbox" checked={draft.showDate} onChange={(e) => change("showDate", e.target.checked)} />
          Show wedding date
        </label>
        <button className="btn" disabled={busy}>
          Save guest page
        </button>
        <p role="status">{status}</p>
      </form>
      <aside className="guest-preview-panel" aria-label="Guest page preview">
        <div className="phone-frame">
        <div
          className={"guest-theme guest-theme-" + draft.theme}
          style={{ "--guest-accent": draft.accent } as React.CSSProperties}
        >
          <div className="guest-heading">
            <h3>{title}</h3>
            <strong>{names}</strong>
            {draft.showDate && date && <p>{date}</p>}
          </div>
          {draft.showCover &&
            (cover ? (
              <img src={cover} alt="Wedding cover" className="guest-banner" />
            ) : (
              <div className="guest-banner cover-placeholder">
                <span>Your cover photo goes here</span>
                {addCover && (
                  <button type="button" className="link" onClick={addCover}>
                    Add one in Details
                  </button>
                )}
              </div>
            ))}
          {welcome && (
            <p className="preview-welcome">
              {note.trim() ||
                "Share a photo or a note with " + names + ". The best ones go in their wedding newspaper."}
            </p>
          )}
          <div className="preview-copy">
            <strong>{draft.photoTitle || "Share a photo"}</strong>
            <p>{draft.thanks || "Thanks for sharing a photo with us."}</p>
          </div>
        </div>
        </div>
      </aside>
    </section>
  );
}

type PreviewStory = Parameters<typeof Gallery>[0]["stories"][number];

// The layout preview shows this wedding's approved photos. Empty frames stand in until there are enough.
function previewStories(stories: PreviewStory[], count: number) {
  const frames = stories.slice(0, count);
  for (let i = frames.length; i < count; i++)
    frames.push({ id: "frame-" + i, headline: "Guest photo", caption: "", byline: "", photo: null });
  return frames;
}

const projectorThemes = [
  { name: "Night", background: "#131410", ink: "#fcf9f2" },
  { name: "Newsprint", background: "#faf8f1", ink: "#1e1c18" },
  { name: "Ivory", background: "#f3ecdf", ink: "#3b2a1e" },
  { name: "Wine", background: "#3a0d12", ink: "#f8efe6" },
  { name: "Garden", background: "#1f3329", ink: "#eef3e8" },
] as const;

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const clamp = (next: number) => Math.max(min, Math.min(max, Math.round(next) || min));
  return (
    <div className="pj-field">
      <label htmlFor={id}>{label}</label>
      <div className="pj-stepper">
        <button type="button" aria-label={"Fewer " + label.toLowerCase()} disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}>
          −
        </button>
        <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value}
          onChange={(e) => onChange(clamp(+e.target.value))} />
        <button type="button" aria-label={"More " + label.toLowerCase()} disabled={value >= max}
          onClick={() => onChange(clamp(value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="pj-field pj-slider">
      <label htmlFor={id}>
        {label}
        <output htmlFor={id}>
          {value}
          {unit}
        </output>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        style={{ "--fill": ((value - min) / (max - min)) * 100 + "%" } as React.CSSProperties}
        onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}

function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  const index = Math.max(0, options.findIndex(([key]) => key === value));
  return (
    <fieldset className="pj-field">
      <legend>{label}</legend>
      <div className="pj-segments" style={{ "--count": options.length, "--index": index } as React.CSSProperties}>
        <span className="pj-segment-thumb" aria-hidden="true" />
        {options.map(([key, text]) => (
          <label key={key}>
            <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type ProjectorSettingsProps = {
  value?: Partial<ProjectorAppearance>;
  save: (value: ProjectorAppearance) => Promise<void>;
  title?: string;
  stories?: PreviewStory[];
};

// A row that says whether the custom layout is on, and opens its editor in a dialog, so designing a layout
// doesn't push the rest of the projector controls down the page.
export function ProjectorSettings(props: ProjectorSettingsProps) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const custom = !!props.value?.custom;
  return (
    <div className="pj-launch">
      <div>
        <h3>Custom projector layout</h3>
        <p>{custom ? "On. Your layout replaces the presets." : "Design your own screen instead of using a preset."}</p>
        {notice && <p role="status">{notice}</p>}
      </div>
      <button type="button" className="btn secondary small" onClick={() => { setNotice(""); setOpen(true); }}>
        {custom ? "Edit custom layout" : "Design a layout"}
      </button>
      {open && (
        <ProjectorEditor
          {...props}
          close={(saved) => {
            setOpen(false);
            if (saved) setNotice("Projector layout saved.");
          }}
        />
      )}
    </div>
  );
}

function ProjectorEditor({ value, save, title, stories = [], close }: ProjectorSettingsProps & { close: (saved: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = useRef(false);
  const { draft, change, submit, busy, status } = useSettings(defaultProjector, value, async (settings) => {
    await save(settings);
    saved.current = true;
    dialog.current?.close();
  });
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const theme = projectorThemes.find((t) => t.background === draft.background && t.ink === draft.ink);
  return (
    <dialog
      ref={dialog}
      className="pj-dialog"
      aria-label="Custom projector layout"
      onClose={(event) => {
        event.stopPropagation();
        close(saved.current);
      }}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
    >
    <form className={"projector-settings" + (draft.custom ? " is-custom" : "")} onSubmit={submit}>
      <header className="pj-head">
        <div>
          <h3>Custom projector layout</h3>
          <p>{draft.custom ? "Your layout replaces the presets." : "Turn this on to design your own screen instead of using a preset."}</p>
        </div>
        <button type="button" className="close" aria-label="Close" disabled={busy} onClick={() => dialog.current?.close()}>
          ×
        </button>
        <label className="pj-switch">
          <input type="checkbox" checked={draft.custom} onChange={(e) => change("custom", e.target.checked)} />
          <span className="sr-only">Use custom layout</span>
          <span className="pj-switch-track" aria-hidden="true" />
        </label>
      </header>
      <div className="pj-body" inert={!draft.custom} aria-hidden={!draft.custom}>
        <div className="pj-body-inner">
          <div className="pj-dock">
          <div
            className={"pj-preview qr-" + draft.qr + (draft.masthead ? "" : " no-masthead")}
            style={{ background: draft.background, color: draft.ink }}
            aria-label="Layout preview"
            role="img"
          >
            {draft.masthead && <div className="pj-preview-mast">{title || "The Wedding Times"}</div>}
            <div className="pj-preview-body">
              <div className="pj-preview-stage">
                <Gallery layout="gallery" appearance={draft} stories={previewStories(stories, draft.count)} />
              </div>
              {draft.qr !== "hidden" && (
                <div className="pj-preview-qr" aria-hidden="true">
                  <svg viewBox="0 0 21 21">
                    <path d="M0 0h7v7H0zM2 2v3h3V2zM14 0h7v7h-7zm2 2v3h3V2zM0 14h7v7H0zm2 2v3h3v-3zM9 0h2v2H9zm0 4h3v2H9zM8 8h3v2H8zm5 0h2v3h-2zm4 0h4v2h-4zM9 12h2v3H9zm4 1h3v2h-3zm5 1h3v2h-3zM9 17h2v4H9zm4 0h2v2h-2zm4 1h4v3h-4zM0 9h2v2H0zm4 0h3v2H4z" />
                  </svg>
                </div>
              )}
            </div>
          </div>
          </div>

          <section className="pj-group">
            <h4>Grid</h4>
            <div className="pj-row">
              <Stepper label="Photos per slide" value={draft.count} min={1} max={12} onChange={(v) => change("count", v)} />
              <Stepper label="Columns" value={draft.columns} min={1} max={6} onChange={(v) => change("columns", v)} />
            </div>
            <Slider label="Space between photos" value={draft.gap} min={0} max={36} unit="px" onChange={(v) => change("gap", v)} />
            <Segments
              label="Photo fit"
              value={draft.fit}
              options={[["cover", "Fill the frame"], ["contain", "Whole photo"]] as const}
              onChange={(v) => change("fit", v)}
            />
          </section>

          <section className="pj-group">
            <h4>Colors</h4>
            <div className="pj-themes" role="group" aria-label="Color presets">
              {projectorThemes.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  aria-pressed={theme?.name === t.name}
                  onClick={() => {
                    change("background", t.background);
                    change("ink", t.ink);
                  }}
                >
                  <span style={{ background: t.background, color: t.ink }}>Aa</span>
                  {t.name}
                </button>
              ))}
            </div>
            <ColorField
              label="Background"
              value={draft.background}
              presets={projectorThemes.map((t) => t.background)}
              onChange={(value) => change("background", value)}
            />
            <ColorField
              label="Text color"
              value={draft.ink}
              presets={[...new Set(projectorThemes.map((t) => t.ink))]}
              onChange={(value) => change("ink", value)}
            />
          </section>

          <section className="pj-group">
            <h4>Text</h4>
            <Segments
              label="Headlines"
              value={draft.text}
              options={[["overlay", "On photo"], ["below", "Below"], ["hidden", "Hidden"]] as const}
              onChange={(v) => change("text", v)}
            />
            <Slider label="Text size" value={draft.textSize} min={70} max={160} step={5} unit="%" onChange={(v) => change("textSize", v)} />
            <div className="pj-toggles">
              {(
                [
                  ["captions", "Captions"],
                  ["bylines", "Guest names"],
                  ["masthead", "Masthead"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="pj-chip">
                  <input type="checkbox" checked={draft[key]} onChange={(e) => change(key, e.target.checked)} />
                  <span>
                    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8l4.6-5.3" /></svg>
                    {"Show " + label.toLowerCase()}
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="pj-group">
            <h4>QR code</h4>
            <label className="pj-field">
              QR position
              <Select value={draft.qr} onChange={(e) => change("qr", e.target.value as ProjectorAppearance["qr"])}>
                <option value="right">Right of the photos</option>
                <option value="left">Left of the photos</option>
                <option value="hidden">Hidden during slides</option>
              </Select>
            </label>
          </section>
        </div>
      </div>
      <div className="pj-save">
        <p role="status">{status}</p>
        <button type="button" className="btn secondary" disabled={busy} onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : "Save projector layout"}
        </button>
      </div>
    </form>
    </dialog>
  );
}
