"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { get, set } from "idb-keyval";
import { createPortal } from "react-dom";
import { PrintedBrand } from "../brand";
import { preparePhoto } from "../studio/wedding";
import "./table-card.css";
import { Select } from "../ui/select";
import { tourSignal } from "../studio/tour/steps";
import { ColorField, paperColors } from "../ui/controls";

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
  table: "",
  size: "a6" as keyof typeof sizes,
  landscape: false,
  brand: false,
  names: true,
  // The wedding date and venue, from Details.
  dateline: true,
  url: false,
  ink: "",
  paper: "",
  position: "top",
  fit: "cover",
  border: true,
};

type Card = typeof initial & { photo?: Blob };

// Cards saved before the name, date and venue moved to Details kept their own copies as text.
function restoreCard(saved: Partial<Record<keyof Card, unknown>> | null | undefined): Card {
  const card = { ...initial, ...(saved as Partial<Card>) };
  if (typeof card.dateline !== "boolean") card.dateline = true;
  delete (card as Partial<Record<string, unknown>>).newspaper;
  return card;
}

// The table card as guests will see it, shared by the studio's Table card view, the editor and print.
function CardArtwork({
  card,
  image,
  qr,
  url,
  names,
  newspaper,
  dateline,
  rehearsal,
  style,
  qrTour,
}: {
  card: Card;
  image: string;
  qr: string;
  url: string;
  names: string;
  newspaper?: string;
  dateline?: string;
  rehearsal: boolean;
  style: CSSProperties;
  // Marks the QR code for the tour's "scan this" step.
  qrTour?: boolean;
}) {
  const heading = newspaper || names;
  return (
    <div className="card-artboard" style={style}>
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
          <strong>{heading}</strong>
          {card.names && heading !== names && <span>{names}</span>}
          {card.dateline && dateline && <em>{dateline}</em>}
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
          <img src={qr} alt="Guest QR code" data-tour={qrTour ? "guest-qr" : undefined} />
          <div>
            <h3>{card.message}</h3>
            <p>{card.description}</p>
          </div>
        </div>
        {card.url && <small className="card-address">{url.split("?")[0]}</small>}
      </article>
    </div>
  );
}

export function TableCard({
  names,
  newspaper,
  dateline,
  weddingId,
  qr,
  url,
  rehearsal,
  onOpen,
  children,
}: {
  names: string;
  newspaper?: string;
  // "12 June 2027 · Lake Como", from the wedding's details. Empty until they're set.
  dateline?: string;
  weddingId: string;
  qr: string;
  url: string;
  rehearsal: boolean;
  onOpen: () => void;
  // Guest link actions, shown beside the card.
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [card, edit] = useState<Card>(initial);
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = "afterglow:card:" + weddingId;
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await get<Card>(key);
        const older = !saved && localStorage.getItem("afterglow:stationery:" + weddingId);
        if (active) edit(restoreCard(saved || (older ? JSON.parse(older) : {})));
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
  function print() {
    tourSignal("card-printed");
    window.print();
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
  const artwork = { card, image, qr, url, names, newspaper, dateline, rehearsal, style: variables };
  return (
    <>
      <div className="card-stage">
        <div className="card-stage-art">
          <CardArtwork {...artwork} qrTour />
        </div>
        <div className="card-stage-actions">
          <div className="actions">
            <button
              className="btn"
              type="button"
              data-tour="table-card"
              onClick={() => {
                onOpen();
                setOpen(true);
              }}
            >
              Customize card
            </button>
            <button className="btn secondary" type="button" onClick={print}>
              Print or save PDF
            </button>
          </div>
          <p className="sync">
            {dimensions[0]} × {dimensions[1]} mm, {theme.label.toLowerCase()} design. Print one for each table.
          </p>
          {children}
        </div>
      </div>
      {/* What Print sends to the printer when the editor isn't open. Hidden on screen. */}
      {mounted &&
        !open &&
        createPortal(
          <div className="card-print-sheet" aria-hidden="true">
            <CardArtwork {...artwork} />
          </div>,
          document.body,
        )}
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
              <button type="button" className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </header>
            <div className="card-editor">
              <div className="card-preview">
                <CardArtwork {...artwork} />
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
                <p className="card-from-details">
                  Your names, newspaper title, date and venue come from Details, so they match everywhere.
                </p>
                <label>
                  Table name or number <small>(Optional)</small>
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
                    <span className="btn secondary small" aria-hidden="true">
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
                      <button type="button" className="btn danger small" onClick={() => change("photo", undefined)}>
                        Remove
                      </button>
                    </div>
                  )}
                </fieldset>
                <fieldset>
                  <legend>Colors</legend>
                  <div className="card-colors">
                    <ColorField label="Ink" value={card.ink || theme.ink} onChange={(value) => change("ink", value)} />
                    <ColorField
                      label="Paper"
                      value={card.paper || theme.paper}
                      presets={paperColors}
                      onChange={(value) => change("paper", value)}
                    />
                  </div>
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
                  </div>
                  <div className="card-checks">
                    {(
                      [
                        ["names", "Couple's names"],
                        ["dateline", "Date and venue"],
                        ["border", "Border"],
                        ["brand", "Afterglow logo"],
                        ["url", "Guest URL"],
                      ] as const
                    ).map(([field, label]) => (
                      <label className="check" key={field}>
                        <input
                          type="checkbox"
                          checked={card[field]}
                          onChange={(e) => change(field, e.target.checked)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="card-actions">
                  <button type="submit" className="btn secondary" disabled={busy}>
                    Save card
                  </button>
                  <button type="button" className="btn" disabled={busy} onClick={print}>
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
