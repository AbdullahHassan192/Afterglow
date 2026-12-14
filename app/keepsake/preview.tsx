"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { track } from "../analytics/browser";
import { newId, sampleEdition, samplePublication, storyTextLimits, type SampleName } from "../guest/shared";
import { db } from "../studio/supabase";
import "./preview.css";
import "./designer.css";
import { designs, printOptions, printText, sampleGame, typefaces, type PrintType, type Design } from "./design";
import { GameEditor } from "./game-editor";
import { Select } from "../ui/select";

type PrintableStory = { id: string; headline: string; photo?: string };
type Source = { stories?: PrintableStory[]; partners?: readonly [string, string] } & (
  | { live?: boolean; weddingId: string; editorToken?: never; sample?: never; samplePhoto?: never }
  | { live?: never; weddingId?: never; editorToken: string; sample?: never; samplePhoto?: never }
  | { live?: never; weddingId?: never; editorToken?: never; sample: SampleName; samplePhoto?: { id: string; caption: string } }
);
type Preview = { url: string; name: string; exportId: string; requestedAt: number; pdf?: PDFDocumentProxy };

function printAnalytics(weddingId?: string, live?: boolean, sample?: SampleName) {
  return { actor_role: weddingId ? "host" : "visitor", surface: "print", mode: weddingId ? (live ? "live" : "rehearsal") : sample ? "sample" : "qr_demo",
    wedding_id: weddingId, edition_type: live ? "full" : "proof" } as const;
}

export default function Keepsake({ trigger, ...source }: Source & { trigger?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={trigger ? "btn live-primary" : "link"} onClick={() => setOpen(true)}>
        {trigger ?? "Preview PDF"}
      </button>
      {open && <KeepsakeDialog {...source} close={() => setOpen(false)} />}
    </>
  );
}

function KeepsakeDialog({ live, weddingId, editorToken, sample, samplePhoto, stories = [], partners, close }: Source & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const example = sample ? sampleEdition(sample) : undefined;
  const samplePartners = example?.couple.split(" & ");
  const key = "print-design:" + (sample ? "homepage-" + sample : weddingId ?? "sample");
  const defaultTitle = example ? samplePublication(example.city) : "";
  const [sampleFields, setSampleFields] = useState({ sampleTitle: defaultTitle, sampleMessage: "" });
  const [sampleContent, setSampleContent] = useState(sampleFields);
  const [options, setOptions] = useState(() => {
    let stored: Record<string, unknown> | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {}
    const initial = printOptions(stored ?? (sample ? { game: sampleGame } : null), example?.stories.map(story => story.photo));
    if (samplePhoto) initial.order = [samplePhoto.id, ...initial.order.filter(id => id !== samplePhoto.id)];
    return initial;
  });
  function customize(change: Partial<typeof options>) {
    const next = { ...options, ...change };
    setOptions(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    setPreview(undefined);
    setError("");
    setPage(1);
    dialog.current?.scrollTo({ top: 0 });
  }
  const [ink, setInk] = useState<string>();
  const [dragged, setDragged] = useState<string>();
  const ordered = [
    ...options.order.flatMap((id) => stories.filter((story) => story.id === id)),
    ...stories.filter((story) => !options.order.includes(story.id)),
  ];
  function move(id: string, target: string) {
    const order = ordered.map((story) => story.id);
    const position = order.indexOf(target);
    if (id === target || position < 0 || !order.includes(id)) return;
    order.splice(order.indexOf(id), 1);
    order.splice(position, 0, id);
    customize({ order });
  }
  const [attempt, setAttempt] = useState(0);
  const analytics = printAnalytics(weddingId, live, sample);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    let task: ReturnType<(typeof import("pdfjs-dist"))["getDocument"]> | undefined;
    const exportId = newId();
    const requestedAt = performance.now();
    const analytics = { ...printAnalytics(weddingId, live, sample), export_id: exportId };

    async function prepare() {
      const token = sample ? undefined : await (editorToken ?? db?.auth.getSession().then(({ data }) => data.session?.access_token));
      if (controller.signal.aborted) return;
      if (!sample && !token) throw new Error("Sign in to preview this paper.");
      track("pdf_generation_requested", { ...analytics, design: options.design });
      const response = await fetch(sample ? "/api/sample/preview" : "/api/edition", {
        method: "POST",
        headers: { ...(token ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json" },
        body: JSON.stringify({ ...options, ...(sample ? { sample, ...sampleContent, samplePhoto } : editorToken ? { demo: true } : { weddingId }) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error ?? "Couldn't prepare the PDF. Try again.");
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const filename = response.headers.get("content-disposition")?.match(/filename\*=UTF-8''(.+)$/)?.[1];
      objectUrl = URL.createObjectURL(blob);
      const file = { url: objectUrl, name: filename ? decodeURIComponent(filename) : "Guestpaper.pdf", exportId, requestedAt };
      try {
        const { GlobalWorkerOptions, getDocument } = await import("pdfjs-dist");
        const data = await blob.arrayBuffer();
        if (controller.signal.aborted) return;
        GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
        task = getDocument({ data });
        const pdf = await task.promise;
        if (!controller.signal.aborted) setPreview({ ...file, pdf });
      } catch {
        if (!controller.signal.aborted) {
          track("pdf_export_failed", { ...analytics, stage: "preview", error_code: "decode_failed" });
          setPreview(file);
        }
      }
    }

    void prepare().catch((error) => {
      if (!controller.signal.aborted) {
        track("pdf_export_failed", { ...analytics, stage: "request", error_code: "export_failed" });
        setError(error.message || "Couldn't prepare the PDF. Try again.");
      }
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      void task?.destroy().catch(() => {});
    };
  }, [weddingId, editorToken, live, attempt, options, sample, sampleContent, samplePhoto]);

  function goToPage(number: number) {
    setPage(number);
    dialog.current?.scrollTo({ top: 0 });
  }

  function refresh() {
    setError("");
    setPreview(undefined);
    goToPage(1);
    setAttempt(attempt + 1);
  }

  return (
    <dialog
      className="keepsake-dialog"
      ref={dialog}
      aria-labelledby={heading}
      onClose={(event) => {
        event.stopPropagation();
        close();
      }}
    >
      <div className="keepsake-top">
        <header className="keepsake-header">
          <div>
            <h2 id={heading}>{sample ? "Make a sample newspaper" : "Print preview"}</h2>
            <p>{sample ? "Edit a sample wedding and download the A4 proof." : `A4 · ${editorToken ? "Demo edition" : live ? "Wedding Edition" : "Rehearsal edition"}`}</p>
          </div>
          <button
            type="button"
            className="close"
            aria-label="Close print preview"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {example && (
          <div className="sample-proof-cover">
            <label>
              Change the cover photo
              <Select value={options.order[0] ?? example.stories[0].photo}
                onChange={(event) => customize({ order: [event.target.value] })}>
                {example.stories.map(story => <option key={story.photo} value={story.photo}>{story.headline}</option>)}
              </Select>
            </label>
          </div>
        )}
        <details className="print-customize print-game">
          <summary>{sample ? "Newspaper name and messages" : "Guest messages"}</summary>
          <label>
            <input type="checkbox" checked={options.includeMessages} onChange={(event) => customize({ includeMessages: event.target.checked })} />
            {sample ? "Include sample guest messages" : "Include approved guest messages"}
          </label>
          {sample && <form onSubmit={(event) => {
            event.preventDefault();
            setPreview(undefined);
            setError("");
            goToPage(1);
            setSampleContent({ sampleTitle: printText(sampleFields.sampleTitle, 55), sampleMessage: printText(sampleFields.sampleMessage, storyTextLimits.caption) });
          }}>
            <label>
              Newspaper name
              <input maxLength={55} value={sampleFields.sampleTitle} onChange={(event) => setSampleFields({ ...sampleFields, sampleTitle: event.target.value })} />
            </label>
            <label>
              Add a sample message
              <textarea rows={2} maxLength={storyTextLimits.caption} value={sampleFields.sampleMessage}
                onChange={(event) => setSampleFields({ ...sampleFields, sampleMessage: event.target.value })} />
            </label>
            <button type="submit" className="btn">Update sample</button>
          </form>}
        </details>
        <GameEditor game={options.game}
          partners={partners ?? [samplePartners?.[0] ?? "Partner one", samplePartners?.[1] ?? "Partner two"]}
          onSave={(game) => customize({ game })} />
        <div className="print-choices">
          <div className="print-themes" role="group" aria-label="Newspaper design">
            {(Object.keys(designs) as Design[]).map((id) => {
              const theme = designs[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={options.design === id}
                  onClick={() => {
                    setInk(undefined);
                    customize({ design: id });
                  }}
                >
                  <span
                    style={{
                      background: theme.paper,
                      color: theme.ink,
                      borderColor: theme.accent,
                      fontFamily: id === "classic" ? "var(--mast)" : id === "modern" ? "Arial" : "var(--serif)",
                    }}
                  >
                    Aa
                  </span>
                  {theme.name}
                </button>
              );
            })}
          </div>
          <div className="print-switches">
            <p>{designs[options.design].description}</p>
            <label>
              <input
                type="checkbox"
                checked={options.mono}
                onChange={(e) => customize({ mono: e.target.checked })}
              />{" "}
              Black & white photos
            </label>
            <label>
              <input
                type="checkbox"
                checked={options.solo}
                onChange={(e) => customize({ solo: e.target.checked })}
              />{" "}
              One story per page
            </label>
          </div>
        </div>
        {preview && (
          <div className="keepsake-controls">
            {preview.pdf && (
              <div className="keepsake-pages" role="group" aria-label="Preview pages">
                <button type="button" className="link" disabled={page === 1} onClick={() => goToPage(page - 1)}>
                  Previous
                </button>
                <span aria-live="polite">
                  Page {page} of {preview.pdf.numPages}
                </span>
                <button
                  type="button"
                  className="link"
                  disabled={page === preview.pdf.numPages}
                  onClick={() => goToPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
            <a className="btn red" href={preview.url} download={preview.name} onClick={() => track("pdf_download_started", {
              ...analytics, export_id: preview.exportId, page_count: preview.pdf?.numPages,
            })}>
              Download the edition
            </a>
            <button type="button" className="link" onClick={refresh}>
              Refresh preview
            </button>
          </div>
        )}
        <details className="print-customize">
          <summary>Typography and ink</summary>
          <label>
            Headline type{" "}
            <Select
              value={options.typography}
              onChange={(e) => customize({ typography: e.target.value as PrintType })}
            >
              {Object.entries(typefaces).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Accent ink{" "}
            <input
              aria-label="Accent ink"
              type="color"
              value={ink ?? (options.accent || designs[options.design].accent)}
              onChange={(e) => setInk(e.target.value)}
            />
          </label>
          {!!ink && (
            <button
              className="link"
              onClick={() => {
                customize({ accent: ink });
                setInk(undefined);
              }}
            >
              Apply ink
            </button>
          )}
          {options.accent && (
            <button
              className="link"
              onClick={() => {
                setInk(undefined);
                customize({ accent: "" });
              }}
            >
              Reset ink
            </button>
          )}
        </details>
        {ordered.length > 0 && (
          <details className="print-customize">
            <summary>Arrange stories for print</summary>
            <p>Drag stories or use the arrow buttons to change their order.</p>
            {!!options.order.length && (
              <button className="link" onClick={() => customize({ order: [] })}>
                Use publication order
              </button>
            )}
            <ol>
              {ordered.map((story, index) => (
                <li
                  key={story.id}
                  draggable
                  onDragStart={() => setDragged(story.id)}
                  onDragEnd={() => setDragged(undefined)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged) move(dragged, story.id);
                    setDragged(undefined);
                  }}
                >
                  {story.photo && <img src={story.photo} alt="" loading="lazy" />}
                  <span>
                    {index === 0 && <small>Cover</small>}
                    {story.headline}
                  </span>
                  <button
                    disabled={index === 0}
                    aria-label={"Move up " + story.headline}
                    onClick={() => move(story.id, ordered[index - 1].id)}
                  >
                    ↑
                  </button>
                  <button
                    disabled={index === ordered.length - 1}
                    aria-label={"Move down " + story.headline}
                    onClick={() => move(story.id, ordered[index + 1].id)}
                  >
                    ↓
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      {preview ? (
        <div className="keepsake-sheet">
          {preview.pdf ? (
            <PreviewPage key={`${preview.exportId}:${page}`} pdf={preview.pdf} page={page} url={preview.url} onResult={rendered => {
              const proofAnalytics = { ...analytics, export_id: preview.exportId };
              if (rendered) track("pdf_preview_ready", { ...proofAnalytics, page_count: preview.pdf!.numPages,
                duration_ms: Math.round(performance.now() - preview.requestedAt) }, { once: preview.exportId });
              else track("pdf_export_failed", { ...proofAnalytics, stage: "preview", error_code: "export_failed" }, { once: `${preview.exportId}:${page}` });
            }} />
          ) : (
            <OpenPreview url={preview.url} />
          )}
        </div>
      ) : error ? (
        <div className="keepsake-message">
          <p role="alert">{error}</p>
          <button type="button" className="link" onClick={refresh}>
            Try again
          </button>
        </div>
      ) : (
        <p className="keepsake-message" role="status">
          Preparing your edition…
        </p>
      )}
    </dialog>
  );
}

function OpenPreview({ url }: { url: string }) {
  return (
    <p className="keepsake-message">
      This browser couldn't show the preview.{" "}
      <a className="link" href={url} target="_blank" rel="noreferrer">
        Open the PDF
      </a>
    </p>
  );
}

function PreviewPage({ pdf, page, url, onResult }: { pdf: PDFDocumentProxy; page: number; url: string; onResult: (rendered: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const report = useEffectEvent((rendered: boolean) => onResult(rendered));

  useEffect(() => {
    let active = true;
    let task: RenderTask | undefined;
    pdf
      .getPage(page)
      .then(async (sheet) => {
        const element = canvas.current;
        if (!element || !active) return;
        const viewport = sheet.getViewport({ scale: 1.7 });
        element.width = Math.ceil(viewport.width);
        element.height = Math.ceil(viewport.height);
        task = sheet.render({ canvas: element, viewport });
        await task.promise;
        if (active) {
          setLoaded(true);
          report(true);
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          report(false);
        }
      });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdf, page]);

  if (failed) return <OpenPreview url={url} />;
  return (
    <>
      {!loaded && (
        <p className="keepsake-message" role="status">
          Drawing page {page}…
        </p>
      )}
      <canvas
        ref={canvas}
        className={loaded ? "" : "sr-only"}
        role="img"
        aria-label={"Print preview of page " + page}
      />
    </>
  );
}
