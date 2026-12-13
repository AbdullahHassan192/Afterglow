"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { track } from "../analytics/browser";
import { newId } from "../guest/shared";
import { db } from "../studio/supabase";
import "./preview.css";
import "./designer.css";
import { designs, printOptions, typefaces, type PrintType, type Design } from "./design";

type PrintableStory = { id: string; headline: string; photo?: string };
type Source = { stories?: PrintableStory[] } & (
  | { live?: boolean; weddingId: string; editorToken?: never }
  | { live?: never; weddingId?: never; editorToken: string }
);
type Preview = { url: string; name: string; exportId: string; requestedAt: number; pdf?: PDFDocumentProxy };

function printAnalytics(weddingId?: string, live?: boolean) {
  return { actor_role: weddingId ? "host" : "visitor", surface: "print", mode: weddingId ? (live ? "live" : "rehearsal") : "qr_demo",
    wedding_id: weddingId, edition_type: live ? "full" : "proof" } as const;
}

export default function Keepsake(source: Source) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>
        Preview PDF
      </button>
      {open && <KeepsakeDialog {...source} close={() => setOpen(false)} />}
    </>
  );
}

function KeepsakeDialog({ live, weddingId, editorToken, stories = [], close }: Source & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const key = "print-design:" + (weddingId ?? "sample");
  const [options, setOptions] = useState(() => {
    try {
      return printOptions(JSON.parse(localStorage.getItem(key) ?? "{}"));
    } catch {
      return printOptions(null);
    }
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

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    let task: ReturnType<(typeof import("pdfjs-dist"))["getDocument"]> | undefined;
    const exportId = newId();
    const requestedAt = performance.now();
    const analytics = { ...printAnalytics(weddingId, live), export_id: exportId };

    async function prepare() {
      const token = await (editorToken ?? db?.auth.getSession().then(({ data }) => data.session?.access_token));
      if (controller.signal.aborted) return;
      if (!token) throw new Error("Sign in to preview this paper.");
      track("pdf_generation_requested", { ...analytics, design: options.design });
      const response = await fetch("/api/edition", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ ...options, ...(editorToken ? { demo: true } : { weddingId }) }),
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
  }, [weddingId, editorToken, live, attempt, options]);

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
            <h2 id={heading}>Print preview</h2>
            <p>A4 · {editorToken ? "Demo edition" : live ? "Wedding Edition" : "Rehearsal edition"}</p>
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
              ...printAnalytics(weddingId, live), export_id: preview.exportId, page_count: preview.pdf?.numPages,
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
            <select
              value={options.typography}
              onChange={(e) => customize({ typography: e.target.value as PrintType })}
            >
              {Object.entries(typefaces).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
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
            <p>The first story becomes the cover. Drag stories or use the arrow buttons.</p>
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
              const analytics = { ...printAnalytics(weddingId, live), export_id: preview.exportId };
              if (rendered) track("pdf_preview_ready", { ...analytics, page_count: preview.pdf!.numPages,
                duration_ms: Math.round(performance.now() - preview.requestedAt) }, { once: preview.exportId });
              else track("pdf_export_failed", { ...analytics, stage: "preview", error_code: "export_failed" }, { once: `${preview.exportId}:${page}` });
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
