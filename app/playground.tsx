"use client";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { editions, imagePath } from "./editions";
import { Composer, type Entry, type Publication, type ComposerProps } from "./composer";
import { newId, screenLayouts, rotatesOne, type ScreenLayout } from "./guest/shared";
import { Gallery } from "./wall";
import "./workshop.css";
import { Select } from "./ui/select";

const modes = ["Newspaper", "Projector", "Guest"] as const;
export type Mode = (typeof modes)[number];
const samples = editions.flatMap((w) =>
  w.stories.map((s) => ({
    id: s.photo,
    photo: imagePath(s.photo),
    headline: s.headline,
    caption: s.caption,
    byline: s.by,
    crop: s.y,
  })),
);
const start: Entry[] = [
  ...samples.slice(0, 4),
  {
    id: "note",
    headline: "A note from Noor",
    caption: "Keep the chai pot warm for Sunday mornings.",
    byline: "Noor",
  },
  {
    id: "game",
    headline: "Who will start dancing first?",
    caption: "18 guests chose Meher. Ali got 7 votes. The couple picked Meher.",
    byline: "Table talk",
  },
];
const samplePub = { title: "The Wedding Times", date: "12 December 2026, Lahore" };

export function HostComposer(props:ComposerProps) {
  const [mode, change] = useState<Mode>();
  return (
    <>
      <button className="btn red" onClick={() => change("Newspaper")}>
        Design each page
      </button>
      {mode && <Playground mode={mode} change={change} host={props} />}
    </>
  );
}
export function Playground({
  mode,
  change,
  host,
}: {
  mode?: Mode;
  change: (mode?: Mode) => void;
  host?: ComposerProps;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const urls = useRef<string[]>([]);
  const [mounted, mount] = useState(false);
  const [photos, fill] = useState<Entry[]>(samples);
  const [added, insert] = useState<Entry>();
  const [choice, choose] = useState(samples[1].photo);
  const [heading, type] = useState(samples[1].headline);
  const [note, write] = useState("");
  const [layout, style] = useState<ScreenLayout>("cinema");
  const [count, size] = useState(3),
    [cursor, step] = useState(1),
    [seconds, time] = useState(8);
  const [paused, pause] = useState(false),
    [muted, mute] = useState<string[]>([]);
  const [message, say] = useState("");
  const [vote, voted] = useState("");
  const active = photos.filter((p) => !muted.includes(p.id));
  const amount = rotatesOne(layout) ? 1 : Math.min(count, active.length);
  useEffect(() => {
    mount(true);
    return () => urls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    if (mode && mounted) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
      say("");
    }
  }, [mode, mounted]);
  useEffect(() => {
    if (mode !== "Projector" || paused || !active.length) return;
    const id = setInterval(() => step((x) => (x + amount) % active.length), seconds * 1000);
    return () => clearInterval(id);
  }, [mode, paused, seconds, amount, active.length]);
  if (!mounted) return null;
  function upload(files: FileList | null) {
    if (!files) return;
    const incoming = Array.from(files)
      .filter((f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size <= 15 * 1024 * 1024)
      .map((f) => {
        const photo = URL.createObjectURL(f);
        urls.current.push(photo);
        return { id: newId(), photo, headline: "Your wedding photo", caption: "", byline: "" };
      });
    if (!incoming.length) {
      say("Choose a JPEG, PNG or WebP up to 15 MB.");
      return;
    }
    fill([...incoming, ...photos]);
    step(0);
    choose(incoming[0].photo);
    type("");
    say("Your photos are in the gallery for this visit.");
    if (mode === "Newspaper") insert(incoming[0]);
  }
  return createPortal(
    <dialog ref={dialog} className="workshop" onClose={() => change()} aria-label="Wedding studio">
      <div className="workshop-bar">
        <strong>{host ? "Newspaper editor" : "Try Guestpaper"}</strong>
        {!host && (
          <nav>
            {modes.map((x) => (
              <button key={x} aria-pressed={mode === x} onClick={() => change(x)}>
                {x}
              </button>
            ))}
          </nav>
        )}
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
      {!host && (
        <div className="upload-strip">
          <label className="btn red">
            Add your photos
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <span role="status">{message || "Your photos stay in this tab. Refresh to clear the demo."}</span>
        </div>
      )}
      <div hidden={mode !== "Newspaper"}>
        <Composer
          entries={host?.entries ?? [...photos, ...start.slice(4)]}
          pub={host?.pub ?? samplePub}
          cover={host?.cover}
          votes={host?.votes}
          partners={host?.partners}
          addition={added}
        />
      </div>
      {mode === "Projector" && (
        <div className="compose">
          <div className="press-tools">
            <h3>Projector settings</h3>
            <label>
              Layout
              <Select value={layout} onChange={(e) => style(e.target.value as ScreenLayout)}>
                {Object.entries(screenLayouts).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            <div className="tool-line">
              <label>
                Photos per slide
                <Select
                  value={amount}
                  onChange={(e) => {
                    size(+e.target.value);
                    if (+e.target.value === 1) style("single");
                    else if (rotatesOne(layout)) style("gallery");
                  }}
                >
                  {Array.from({ length: Math.min(12, active.length) }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </Select>
              </label>
              <label>
                Slide duration
                <Select value={seconds} onChange={(e) => time(+e.target.value)}>
                  {[5, 8, 12, 20, 30, 60].map((x) => (
                    <option value={x} key={x}>
                      {x} seconds
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <div className="tool-line">
              <button onClick={() => step((x) => (x + active.length - amount) % active.length)}>Previous</button>
              <button onClick={() => pause(!paused)}>{paused ? "Resume" : "Pause"}</button>
              <button onClick={() => step((x) => (x + amount) % active.length)}>Next</button>
            </div>
            <button
              className="link"
              onClick={async () => {
                try {
                  await screen.current!.requestFullscreen();
                } catch {
                  say("Full screen is unavailable in this browser.");
                }
              }}
            >
              Full screen
            </button>
            <h3>Choose photos</h3>
            <p>Select a photo to hide it or put it back in the loop.</p>
            <div className="film">
              {photos.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={!muted.includes(p.id)}
                  disabled={active.length === 1 && !muted.includes(p.id)}
                  onClick={() => {
                    mute(muted.includes(p.id) ? muted.filter((x) => x !== p.id) : [...muted, p.id]);
                    step(0);
                  }}
                >
                  <img src={p.photo} alt={p.headline} />
                </button>
              ))}
            </div>
            <button
              className="link"
              onClick={() => {
                insert({ ...active[cursor % active.length] });
                change("Newspaper");
              }}
            >
              Add current photo to the newspaper
            </button>
            <label>
              Current headline
              <input
                maxLength={72}
                value={active[cursor % active.length].headline}
                onFocus={() => pause(true)}
                onChange={(e) =>
                  fill(
                    photos.map((p) =>
                      p === active[cursor % active.length] ? { ...p, headline: e.target.value } : p,
                    ),
                  )
                }
              />
            </label>
          </div>
          <div className="demo-screen" ref={screen}>
            <Gallery
              layout={layout}
              stories={Array.from({ length: amount }, (_, i) => active[(cursor + i) % active.length])}
            />
          </div>
        </div>
      )}
      {mode === "Guest" && (
        <div className="compose">
          <div className="press-tools">
            <h3>Share a photo</h3>
            <div className="film">
              {photos.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={p.photo === choice}
                  onClick={() => {
                    choose(p.photo!);
                    type(p.headline);
                  }}
                >
                  <img src={p.photo} alt={p.headline} />
                </button>
              ))}
            </div>
            <label>
              Headline
              <input maxLength={72} value={heading} onChange={(e) => type(e.target.value)} />
            </label>
            <button
              className="btn red"
              onClick={() => {
                const photo = photos.find((p) => p.photo === choice)!;
                fill([
                  { ...photo, headline: heading.trim() || photo.headline },
                  ...photos.filter((p) => p !== photo),
                ]);
                mute(muted.filter((x) => x !== photo.id));
                step(0);
                style("cinema");
                change("Projector");
              }}
            >
              Show on the projector
            </button>
            <label>
              Leave a note
              <textarea maxLength={155} value={note} onChange={(e) => write(e.target.value)} />
            </label>
            <button
              disabled={!note.trim()}
              className="link"
              onClick={() => {
                insert({ id: "text", headline: "A note for the couple", caption: note, byline: "Guest" });
                change("Newspaper");
                write("");
              }}
            >
              Add note to the newspaper
            </button>
            <h3>Who will start dancing first?</h3>
            <div className="tool-line">
              {["Meher", "Ali"].map((name) => (
                <button key={name} aria-pressed={vote === name} onClick={() => voted(name)}>
                  {name}
                </button>
              ))}
            </div>
            {vote && (
              <>
                <p>
                  Meher got {18 + Number(vote === "Meher")} votes. Ali got {7 + Number(vote === "Ali")}. The couple
                  picked Meher.
                </p>
                <button
                  className="link"
                  onClick={() => {
                    insert({
                      ...start[5],
                      caption:
                        "Meher got " +
                        (18 + Number(vote === "Meher")) +
                        " votes. Ali got " +
                        (7 + Number(vote === "Ali")) +
                        ". The couple picked Meher.",
                    });
                    change("Newspaper");
                  }}
                >
                  Add results to the newspaper
                </button>
              </>
            )}
          </div>
          <div className="demo-screen">
            <Gallery
              layout="single"
              stories={[{ id: "guest", photo: choice, headline: heading, caption: "", byline: "" }]}
            />
          </div>
        </div>
      )}
    </dialog>,
    document.body,
  );
}
