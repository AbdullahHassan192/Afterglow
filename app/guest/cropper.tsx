"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// The frame guests crop to is the frame the newspaper prints and the projector shows.
export const frameRatio = 984 / 600;
export const maxZoom = 4;

export type PhotoView = { x: number; y: number; zoom: number; turns: number };
export const centered: PhotoView = { x: 0, y: 0, zoom: 1, turns: 0 };

type Size = { width: number; height: number };

function rotated(image: Size, turns: number): Size {
  return turns % 2 ? { width: image.height, height: image.width } : image;
}

// How large the photo is drawn so it covers the frame at zoom 1.
function coverScale(image: Size, frame: Size, turns: number) {
  const r = rotated(image, turns);
  return Math.max(frame.width / r.width, frame.height / r.height);
}

// x and y are fractions of the frame, so a view survives a resize or a different output size.
export function clampView(view: PhotoView, image: Size, frame: Size): PhotoView {
  const zoom = Math.min(maxZoom, Math.max(1, view.zoom));
  const r = rotated(image, view.turns);
  const scale = coverScale(image, frame, view.turns) * zoom;
  const limitX = Math.max(0, (r.width * scale - frame.width) / 2 / frame.width);
  const limitY = Math.max(0, (r.height * scale - frame.height) / 2 / frame.height);
  return {
    turns: view.turns,
    zoom,
    x: Math.min(limitX, Math.max(-limitX, view.x)),
    y: Math.min(limitY, Math.max(-limitY, view.y)),
  };
}

export async function renderView(source: Blob, view: PhotoView, width = 1968): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  try {
    const frame = { width, height: Math.round(width / frameRatio) };
    const safe = clampView(view, bitmap, frame);
    const canvas = document.createElement("canvas");
    canvas.width = frame.width;
    canvas.height = frame.height;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#faf8f1";
    context.fillRect(0, 0, frame.width, frame.height);
    context.translate(frame.width / 2 + safe.x * frame.width, frame.height / 2 + safe.y * frame.height);
    context.rotate((safe.turns * Math.PI) / 2);
    const scale = coverScale(bitmap, frame, safe.turns) * safe.zoom;
    context.scale(scale, scale);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || blob.size > 3 * 1024 * 1024) throw new Error("Try a smaller photo.");
    return blob;
  } finally {
    bitmap.close();
  }
}

export type CropLabels = {
  title: string;
  hint: string;
  cancel: string;
  use: string;
  rotate: string;
  zoom: string;
  reset: string;
};

/**
 * A full-screen crop step, like the one in most phone photo apps:
 * drag to move, pinch or scroll to zoom, double-tap to reset.
 * It blocks page scrolling only while it is open.
 */
export function PhotoCropper({
  source,
  initial,
  labels,
  onCancel,
  onDone,
}: {
  source: Blob;
  initial?: PhotoView;
  labels: CropLabels;
  onCancel: () => void;
  onDone: (view: PhotoView) => void;
}) {
  const [src, setSrc] = useState("");
  const [image, setImage] = useState<Size>();
  const [frame, setFrame] = useState<Size>();
  const [view, setView] = useState<PhotoView>(initial ?? centered);
  const frameRef = useRef<HTMLDivElement>(null);
  const useButton = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ view: PhotoView; points: { x: number; y: number }[] } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const moved = useRef(0);

  useEffect(() => {
    const url = URL.createObjectURL(source);
    setSrc(url);
    const probe = new window.Image();
    probe.src = url;
    let active = true;
    probe.decode().then(() => active && setImage({ width: probe.naturalWidth, height: probe.naturalHeight })).catch(() => {});
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [source]);

  useLayoutEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => setFrame({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const { body } = document;
    const before = body.style.overflow;
    body.style.overflow = "hidden";
    const opener = document.activeElement as HTMLElement | null;
    useButton.current?.focus();
    return () => {
      body.style.overflow = before;
      opener?.focus?.();
    };
  }, []);

  const apply = (next: PhotoView) => setView(image && frame ? clampView(next, image, frame) : next);

  // Zoom around a point given in frame pixels from the frame's centre.
  function zoomAt(base: PhotoView, zoom: number, point: { x: number; y: number }) {
    if (!frame) return base;
    const ratio = Math.min(maxZoom, Math.max(1, zoom)) / base.zoom;
    const offsetX = base.x * frame.width;
    const offsetY = base.y * frame.height;
    return {
      ...base,
      zoom: base.zoom * ratio,
      x: (point.x + (offsetX - point.x) * ratio) / frame.width,
      y: (point.y + (offsetY - point.y) * ratio) / frame.height,
    };
  }

  function local(event: { clientX: number; clientY: number }) {
    const box = frameRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  }

  function start() {
    gesture.current = { view, points: [...pointers.current.values()] };
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, local(event));
    if (pointers.current.size === 1) moved.current = 0;
    start();
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current || !frame) return;
    pointers.current.set(event.pointerId, local(event));
    const now = [...pointers.current.values()];
    const { view: base, points } = gesture.current;
    if (now.length === 1 && points.length === 1) {
      const dx = now[0].x - points[0].x;
      const dy = now[0].y - points[0].y;
      moved.current = Math.max(moved.current, Math.hypot(dx, dy));
      apply({ ...base, x: base.x + dx / frame.width, y: base.y + dy / frame.height });
    } else if (now.length >= 2 && points.length >= 2) {
      moved.current = Infinity;
      const before = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) || 1;
      const after = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
      const midBefore = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      const midAfter = { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 };
      const zoomed = zoomAt(base, base.zoom * (after / before), midBefore);
      apply({
        ...zoomed,
        x: zoomed.x + (midAfter.x - midBefore.x) / frame.width,
        y: zoomed.y + (midAfter.y - midBefore.y) / frame.height,
      });
    }
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const point = pointers.current.get(event.pointerId);
    pointers.current.delete(event.pointerId);
    if (pointers.current.size) {
      start();
      return;
    }
    gesture.current = null;
    if (!point || moved.current > 8) return;
    const now = performance.now();
    const tap = lastTap.current;
    if (tap && now - tap.time < 320 && Math.hypot(tap.x - point.x, tap.y - point.y) < 30) {
      lastTap.current = null;
      apply({ ...centered, turns: view.turns });
    } else {
      lastTap.current = { time: now, x: point.x, y: point.y };
    }
  }

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    // React's wheel listener is passive, so register one that can stop the page zooming.
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const box = element!.getBoundingClientRect();
      const point = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
      setView((current) => {
        const next = zoomAt(current, current.zoom * Math.exp(-event.deltaY / 400), point);
        return image && frame ? clampView(next, image, frame) : next;
      });
    }
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  });

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.target !== frameRef.current || !frame) return;
    const step = 24;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      apply({ ...view, x: view.x + dx / frame.width, y: view.y + dy / frame.height });
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      apply(zoomAt(view, view.zoom * 1.2, { x: 0, y: 0 }));
    } else if (event.key === "-") {
      event.preventDefault();
      apply(zoomAt(view, view.zoom / 1.2, { x: 0, y: 0 }));
    }
  }

  // Keep the view inside the frame once the photo and frame sizes are known.
  useEffect(() => {
    if (image && frame) setView((current) => clampView(current, image, frame));
  }, [image, frame]);

  const scale = image && frame ? coverScale(image, frame, view.turns) * view.zoom : 0;
  const changed = view.zoom !== 1 || view.x !== 0 || view.y !== 0 || view.turns !== 0;

  return createPortal(
    <div className="photo-cropper" role="dialog" aria-modal="true" aria-labelledby="photo-cropper-title" onKeyDown={onKeyDown}>
      <header>
        <h2 id="photo-cropper-title">{labels.title}</h2>
        <p>{labels.hint}</p>
      </header>
      <div className="photo-cropper-stage">
        <div
          ref={frameRef}
          className="photo-cropper-frame"
          tabIndex={0}
          aria-label={labels.title}
          aria-describedby="photo-cropper-keys"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {src && image && frame && (
            <img
              src={src}
              alt=""
              draggable={false}
              style={{
                width: image.width * scale,
                height: image.height * scale,
                transform: `translate(-50%, -50%) translate(${view.x * frame.width}px, ${view.y * frame.height}px) rotate(${view.turns * 90}deg)`,
              }}
            />
          )}
          <span className="photo-cropper-grid" aria-hidden="true" />
          <span id="photo-cropper-keys" className="sr-only">Arrow keys move the photo. Plus and minus zoom.</span>
        </div>
      </div>
      <div className="photo-cropper-tools">
        <button type="button" className="photo-cropper-icon" onClick={() => apply({ ...view, x: 0, y: 0, turns: (view.turns + 1) % 4 })} aria-label={labels.rotate} title={labels.rotate}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <label className="photo-cropper-zoom">
          <span className="sr-only">{labels.zoom}</span>
          <input type="range" min={1} max={maxZoom} step={0.01} value={view.zoom} onChange={(event) => apply(zoomAt(view, +event.target.value, { x: 0, y: 0 }))} />
        </label>
        <button type="button" className="photo-cropper-reset" disabled={!changed} onClick={() => apply(centered)}>
          {labels.reset}
        </button>
      </div>
      <footer>
        <button type="button" className="photo-cropper-cancel" onClick={onCancel}>{labels.cancel}</button>
        <button type="button" ref={useButton} className="photo-cropper-use" disabled={!image} onClick={() => onDone(view)}>{labels.use}</button>
      </footer>
    </div>,
    document.body,
  );
}
