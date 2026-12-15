"use client";

import { DateTextInput } from "../date-field";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { get, set } from "idb-keyval";
import { createPortal } from "react-dom";
import { PrintedBrand } from "../brand";
import { preparePhoto } from "../studio/wedding";
import "./table-card.css";
import { Select } from "../ui/select";
import { tourSignal } from "../studio/tour/steps";

const templates = {
  press: { label: "Broadsheet", ink: "#25211c", paper: "#fffdf6", font: "var(--mast)" },
  botanical: { label: "Garden", ink: "#29483a", paper: "#f1f5e9", font: "var(--serif)" },
  ribbon: { label: "Rose", ink: "#742d4a", paper: "#fff2ef", font: "var(--serif)" },
  modern: { label: "Modern", ink: "#182941", paper: "#f4f7fa", font: "Instrument Sans Variable, sans-serif" },
};

const sizes = {
  a6: [105, 148],
  postcard: [101.6, 152.4],
  a5: [148, 210],
};

const initial = {
  style: "press" as keyof typeof templates,
  message: "Share a photo",
  description: "Scan to share a photo or leave us a note.",
  newspaper: "",
  dateline: "",
  table: "",
  size: "a6" as keyof typeof sizes,
  landscape: false,
  brand: false,
  names: true,
  url: false,
  ink: "",
  paper: "",
  position: "top",
  fit: "cover",
  border: true,
};

type Card = typeof initial & { photo?: Blob };
export function TableCard({
  names,
  newspaper,
  weddingId,
  qr,
  url,
  rehearsal,
  onOpen,
}: {
  names: string;
  newspaper?: string;
  weddingId: string;
  qr: string;
  url: string;
  rehearsal: boolean;
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [card, edit] = useState<Card>(initial);
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = "guestpaper:card:" + weddingId;
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await get<Card>(key);
        const older = !saved && localStorage.getItem("guestpaper:stationery:" + weddingId);
        if (active) edit({ ...initial, ...(saved || (older ? JSON.parse(older) : {})) });
      } catch {
        if (active) setError("Could not open your saved card.");
      }
    })();
    return () => {
      active = false;
    };
  }, [key, weddingId]);
  useEffect(() => {
    if (!card.photo) {
      setImage("");
      return;
    }
    const src = URL.createObjectURL(card.photo);
    setImage(src);
    return () => URL.revokeObjectURL(src);
  }, [card.photo]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  function change<K extends keyof Card>(field: K, value: Card[K]) {
    edit((current) => ({ ...current, [field]: value }));
    setError("");
  }
  const theme = templates[card.style] ?? templates.press;
  const [width, height] = sizes[card.size] ?? sizes.a6;
  const dimensions = card.landscape ? [height, width] : [width, height];
  const variables = {
    "--card-ratio": dimensions.join("/"),
    "--card-width": dimensions[0] + "mm",
    "--card-height": dimensions[1] + "mm",
    "--card-ink": card.ink || theme.ink,
    "--card-paper": card.paper || theme.paper,
    "--card-font": theme.font,
  } as CSSProperties;
  return (
    <>
      <button
        className="btn table-card-trigger"
        type="button"
        data-tour="table-card"
        onClick={() => {
          onOpen();
          setOpen(true);
        }}
      >
        Customize table card
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="table-card-dialog"
            onClose={() => setOpen(false)}
            aria-labelledby="card-title"
          >
            <header className="card-toolbar">
              <div>
                <h2 id="card-title">Table card</h2>
                <p>
                  {dimensions[0]} × {dimensions[1]} mm
                </p>
              </div>
              <button className="link" onClick={() => dialog.current?.close()}>
                Close
              </button>
            </header>
            <div className="card-editor">
              <div className="card-preview">
                <div className="card-artboard" style={variables}>
                  <article
                    className={
                      "table-card-print " +
                      (card.border ? "card-border " : "") +
                      (card.landscape ? "card-landscape " : "") +
                      "photo-" +
                      card.position
                    }
                  >
                    <header>
                      {card.brand && <PrintedBrand />}
                      {card.table && <small>{card.table}</small>}
                      {rehearsal && <small>Rehearsal</small>}
                    </header>
                    <div className="card-masthead">
                      <strong>{card.newspaper.trim() || newspaper || names}</strong>
                      {card.names && (card.newspaper || newspaper) && <span>{names}</span>}
                      {card.dateline.trim() && <em>{card.dateline}</em>}
                    </div>
                    {image && (
                      <img
                        className="card-photo"
                        src={image}
                        alt=""
                        style={{ objectFit: card.fit === "contain" ? "contain" : "cover" }}
                      />
                    )}
                    <div className="card-scan">
                      <img src={qr} alt="Guest QR code" />
                      <div>
                        <h3>{card.message}</h3>
                        <p>{card.description}</p>
                      </div>
                    </div>
                    {card.url && <small className="card-address">{url.split("?")[0]}</small>}
                  </article>
                </div>
              </div>
              <form
                className="table-card-fields"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await set(key, card);
                    setError("Card saved.");
                    tourSignal("card-saved");
                  } catch {
                    setError("Could not save the card.");
                  }
                }}
              >
                <fieldset>
                  <legend>Design</legend>
                  <div className="card-swatches">
                    {Object.entries(templates).map(([id, t]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={card.style === id}
                        style={{ background: t.paper, color: t.ink }}
                        onClick={() => edit({ ...card, style: id as Card["style"], ink: "", paper: "" })}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label>
                  Newspaper name
                  <input
                    maxLength={60}
                    value={card.newspaper}
                    placeholder={newspaper || names}
                    onChange={(e) => change("newspaper", e.target.value)}
                  />
                </label>
                <label>
                  Date and place <small>(Optional)</small>
                  <DateTextInput
                    label="Date and place"
                    maxLength={48}
                    value={card.dateline}
                    placeholder="Your date · venue"
                    onChange={(value) => change("dateline", value)}
                  />
                </label>
                <label>
                  Table name or number
                  <input
                    maxLength={24}
                    value={card.table}
                    placeholder="Table 4"
                    onChange={(e) => change("table", e.target.value)}
                  />
                </label>
                <label>
                  Invitation heading
                  <input maxLength={50} value={card.message} onChange={(e) => change("message", e.target.value)} />
                </label>
                <label>
                  Instructions
                  <textarea
                    rows={2}
                    maxLength={110}
                    value={card.description}
                    onChange={(e) => change("description", e.target.value)}
                  />
                </label>
                <fieldset>
                  <legend>Photo</legend>
                  <label className="upload card-upload">
                    <span className="btn secondary" aria-hidden="true">
                      {busy ? "Preparing…" : card.photo ? "Change photo" : "Add a photo"}
                    </span>
                    <input
                      aria-label={card.photo ? "Change the card photo" : "Add a card photo"}
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={busy}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        setBusy(true);
                        try {
                          change("photo", await preparePhoto(file));
                        } catch {
                          setError("Choose a JPEG, PNG or WebP up to 15 MB.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </label>
                  {card.photo && (
                    <div className="card-field-row">
                      <label>
                        Position
                        <Select value={card.position} onChange={(e) => change("position", e.target.value)}>
                          <option value="top">Above QR</option>
                          <option value="bottom">Below QR</option>
                        </Select>
                      </label>
                      <label>
                        Crop
                        <Select value={card.fit} onChange={(e) => change("fit", e.target.value)}>
                          <option value="cover">Fill frame</option>
                          <option value="contain">Show full photo</option>
                        </Select>
                      </label>
                      <button type="button" className="link" onClick={() => change("photo", undefined)}>
                        Remove
                      </button>
                    </div>
                  )}
                </fieldset>
                <fieldset>
                  <legend>Print settings</legend>
                  <div className="card-field-row">
                    <label>
                      Size
                      <Select value={card.size} onChange={(e) => change("size", e.target.value as Card["size"])}>
                        <option value="a6">A6</option>
                        <option value="postcard">4 × 6 inches</option>
                        <option value="a5">A5</option>
                      </Select>
                    </label>
                    <label>
                      Orientation
                      <Select
                        value={card.landscape ? "landscape" : "portrait"}
                        onChange={(e) => change("landscape", e.target.value === "landscape")}
                      >
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </Select>
                    </label>
                    <label>
                      Ink
                      <input
                        type="color"
                        value={card.ink || theme.ink}
                        onChange={(e) => change("ink", e.target.value)}
                      />
                    </label>
                    <label>
                      Paper
                      <input
                        type="color"
                        value={card.paper || theme.paper}
                        onChange={(e) => change("paper", e.target.value)}
                      />
                    </label>
                  </div>
                  {(
                    [
                      ["names", "Couple's names"],
                      ["border", "Border"],
                      ["brand", "Guestpaper logo"],
                      ["url", "Guest URL"],
                    ] as const
                  ).map(([field, label]) => (
                    <label className="card-check" key={field}>
                      <input
                        type="checkbox"
                        checked={card[field]}
                        onChange={(e) => change(field, e.target.checked)}
                      />{" "}
                      {label}
                    </label>
                  ))}
                </fieldset>
                <div className="card-actions">
                  <button type="submit" className="btn secondary" disabled={busy}>
                    Save card
                  </button>
                  <button type="button" className="btn" disabled={busy} onClick={() => {
                    tourSignal("card-printed");
                    window.print();
                  }}>
                    Print or save PDF
                  </button>
                </div>
                {error && <p role="status">{error}</p>}
              </form>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
