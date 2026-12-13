"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { db } from "../studio/supabase";
import "./preview.css";
import {designs,printOptions,type Design} from "./design";

type Source = { live?:boolean; weddingId: string; editorToken?: never } | { live?:never; weddingId?: never; editorToken: string };
type Preview = { url: string; name: string; pdf?: PDFDocumentProxy };

export default function Keepsake(source: Source) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="link" onClick={() => setOpen(true)}>Preview PDF</button>
    {open && <KeepsakeDialog {...source} close={() => setOpen(false)} />}
  </>;
}

function KeepsakeDialog({ live, weddingId, editorToken, close }: Source & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const key="print-design:"+ (weddingId??"sample");
  const [options,setOptions]=useState(()=>{
    try{return printOptions(JSON.parse(localStorage.getItem(key)??"{}"))}catch{return printOptions(null)}
  });
  function customize(change:Partial<typeof options>){
    const next={...options,...change};
    setOptions(next);
    try{localStorage.setItem(key,JSON.stringify(next))}catch{}
    setPreview(undefined);setError("");setPage(1);
    dialog.current?.scrollTo({top:0});
  }
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { dialog.current?.showModal(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;

    async function prepare() {
      const token = editorToken ?? (await db?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Sign in to preview this paper.");
      const response = await fetch("/api/edition", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({...options,...(editorToken ? { demo: true } : { weddingId })}),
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
      const file = { url: objectUrl, name: filename ? decodeURIComponent(filename) : "Guestpaper.pdf" };
      try {
        const { GlobalWorkerOptions, getDocument } = await import("pdfjs-dist");
        const data = await blob.arrayBuffer();
        if (controller.signal.aborted) return;
        GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
        task = getDocument({ data });
        const pdf = await task.promise;
        if (!controller.signal.aborted) setPreview({ ...file, pdf });
      } catch {
        if (!controller.signal.aborted) setPreview(file);
      }
    }

    void prepare().catch(error => {
      if (!controller.signal.aborted) setError(error.message || "Couldn't prepare the PDF. Try again.");
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      void task?.destroy().catch(() => {});
    };
  }, [weddingId, editorToken, attempt,options]);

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

  return <dialog className="keepsake-dialog" ref={dialog} aria-labelledby={heading}
    onClose={event => { event.stopPropagation(); close(); }}>
    <div className="keepsake-top">
      <header className="keepsake-header">
        <div><h2 id={heading}>Print preview</h2><p>A4 · {editorToken ? "Demo edition" : live?"Wedding Edition":"Rehearsal edition"}</p></div>
        <button type="button" className="close" aria-label="Close print preview" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="print-choices">
        <div className="print-themes" role="group" aria-label="Newspaper design">
        {(Object.keys(designs) as Design[]).map(id=>{
          const theme=designs[id];
          return <button key={id} type="button" aria-pressed={options.design===id} onClick={()=>customize({design:id})}>
            <span style={{background:theme.paper,color:theme.ink,borderColor:theme.accent,fontFamily:id==="classic"?"var(--mast)":id==="modern"?"Arial":"var(--serif)"}}>Aa</span>
            {theme.name}
          </button>
        })}
        </div>
        <div className="print-switches">
          <p>{designs[options.design].description}</p>
          <label><input type="checkbox" checked={options.mono} onChange={e=>customize({mono:e.target.checked})}/> Black & white photos</label>
          <label><input type="checkbox" checked={options.solo} onChange={e=>customize({solo:e.target.checked})}/> One story per page</label>
        </div>
      </div>
      {preview && <div className="keepsake-controls">
        {preview.pdf && <div className="keepsake-pages" role="group" aria-label="Preview pages">
          <button type="button" className="link" disabled={page === 1} onClick={() => goToPage(page - 1)}>Previous</button>
          <span aria-live="polite">Page {page} of {preview.pdf.numPages}</span>
          <button type="button" className="link" disabled={page === preview.pdf.numPages} onClick={() => goToPage(page + 1)}>Next</button>
        </div>}
        <a className="btn red" href={preview.url} download={preview.name}>Download the edition</a>
        <button type="button" className="link" onClick={refresh}>Refresh preview</button>
      </div>}
    </div>
    {preview ?
      <div className="keepsake-sheet">
        {preview.pdf ? <PreviewPage key={page} pdf={preview.pdf} page={page} url={preview.url} /> : <OpenPreview url={preview.url} />}
      </div>
    : error ? <div className="keepsake-message">
      <p role="alert">{error}</p><button type="button" className="link" onClick={refresh}>Try again</button>
    </div> : <p className="keepsake-message" role="status">Preparing your edition…</p>}
  </dialog>;
}

function OpenPreview({ url }: { url: string }) {
  return <p className="keepsake-message">This browser couldn't show the preview. <a className="link" href={url}
    target="_blank" rel="noreferrer">Open the PDF</a></p>;
}

function PreviewPage({ pdf, page, url }: { pdf: PDFDocumentProxy; page: number; url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let task: RenderTask | undefined;
    pdf.getPage(page).then(async sheet => {
      const element = canvas.current;
      if (!element || !active) return;
      const viewport = sheet.getViewport({ scale: 1.7 });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      task = sheet.render({ canvas: element, viewport });
      await task.promise;
      if (active) setLoaded(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; task?.cancel(); };
  }, [pdf, page]);

  if (failed) return <OpenPreview url={url} />;
  return <>
    {!loaded && <p className="keepsake-message" role="status">Drawing page {page}…</p>}
    <canvas ref={canvas} className={loaded ? "" : "sr-only"} role="img" aria-label={"Print preview of page " + page} />
  </>;
}
