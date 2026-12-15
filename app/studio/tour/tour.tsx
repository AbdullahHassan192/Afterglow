"use client";

import { get, set } from "idb-keyval";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { track } from "../../analytics/browser";
import type { AnalyticsContext } from "../../analytics/events";
import {
  completed,
  nextStep,
  onTourSignal,
  questionSignature,
  steps,
  type StepId,
  type TourSection,
  type TourSignal,
  type TourState,
} from "./steps";
import { sectionOf, studioSections } from "../sections";
import "./tour.css";

type Progress = {
  signals: TourSignal[];
  baselineQuestions: string;
  welcomed: boolean;
  collapsed: boolean;
  reported: StepId[];
};

const progressKey = (weddingId: string) => "guestpaper:tour:" + weddingId;
// The table card editor keeps its design under this key once it has been saved.
const cardKey = (weddingId: string) => "guestpaper:card:" + weddingId;
const narrow = () => typeof window !== "undefined" && matchMedia("(max-width: 1099px)").matches;
const calm = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Tour({
  weddingId,
  roomId,
  names,
  wedding,
  questions,
  stories,
  show,
  goLive,
  goLiveLabel,
}: Omit<TourState, "signals" | "baselineQuestions"> & {
  weddingId: string;
  roomId: string;
  names: string;
  show: (section: TourSection) => void;
  goLive: () => void;
  goLiveLabel: string;
}) {
  const [progress, setProgress] = useState<Progress>();
  // The step the tour is guiding, and whether its pointer is on screen. Clicking the outlined
  // control hides the pointer but keeps following the step, so it can move on when it's done.
  const [focus, setFocus] = useState<StepId | null>(null);
  const [pointing, setPointing] = useState(false);
  const welcome = useRef<HTMLDialogElement>(null);
  // On a phone the pill floats over the page. It slides away while the page scrolls down,
  // so it doesn't sit on top of what's being read, and comes back on the way up.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = scrollY;
    const scrolled = () => {
      const now = scrollY;
      if (Math.abs(now - last) < 8) return;
      setTucked(narrow() && now > last && now > 80);
      last = now;
    };
    addEventListener("scroll", scrolled, { passive: true });
    return () => removeEventListener("scroll", scrolled);
  }, []);
  const analytics = useMemo<AnalyticsContext>(
    () => ({
      mode: "rehearsal",
      actor_role: "host",
      surface: "studio",
      onboarding_version: "host_rehearsal_v1",
      room_id: roomId,
      wedding_id: weddingId,
    }),
    [roomId, weddingId],
  );

  const save = useCallback(
    (change: (current: Progress) => Progress) =>
      setProgress((current) => {
        if (!current) return current;
        const next = change(current);
        void set(progressKey(weddingId), next).catch(() => {});
        return next;
      }),
    [weddingId],
  );

  // Load saved progress. The first time, remember the sample game so only the couple's own question counts.
  const first = useRef({ questions });
  useEffect(() => {
    let active = true;
    void (async () => {
      const [saved, card] = await Promise.all([
        get<Progress>(progressKey(weddingId)).catch(() => undefined),
        get(cardKey(weddingId)).catch(() => undefined),
      ]);
      if (!active) return;
      const loaded: Progress = saved ?? {
        signals: [],
        baselineQuestions: questionSignature(first.current.questions),
        welcomed: false,
        collapsed: narrow(),
        reported: [],
      };
      if (card && !loaded.signals.includes("card-saved")) loaded.signals = [...loaded.signals, "card-saved"];
      // On a return visit the checklist starts as the small pill, so the studio has the room.
      const seen = "guestpaper:tour-seen:" + weddingId;
      if (saved?.welcomed && !sessionStorage.getItem(seen)) loaded.collapsed = true;
      sessionStorage.setItem(seen, "1");
      setProgress(loaded);
      if (!saved) void set(progressKey(weddingId), loaded).catch(() => {});
    })();
    return () => {
      active = false;
    };
  }, [weddingId]);

  useEffect(
    () =>
      onTourSignal((signal) =>
        save((current) =>
          current.signals.includes(signal) ? current : { ...current, signals: [...current.signals, signal] },
        ),
      ),
    [save],
  );

  const done = useMemo(
    () =>
      progress
        ? completed({
            wedding,
            questions,
            stories,
            signals: progress.signals,
            baselineQuestions: progress.baselineQuestions,
          })
        : new Set<StepId>(),
    [progress, wedding, questions, stories],
  );

  // Report each finished step once, and move the pointer on when the step it follows is done.
  useEffect(() => {
    if (!progress) return;
    const fresh = [...done].filter((id) => !progress.reported.includes(id));
    if (fresh.length) {
      for (const step of fresh) track("onboarding_step_completed", { ...analytics, step });
      save((current) => ({ ...current, reported: [...current.reported, ...fresh] }));
    }
  }, [done, progress, analytics, save]);

  const point = useCallback(
    (id: StepId | null) => {
      setFocus(id);
      setPointing(!!id);
      const step = steps.find((item) => item.id === id);
      if (step) show(step.section);
    },
    [show],
  );

  // Moving on can switch studio views. Wait until the table card or another dialog is closed, so the
  // view it belongs to isn't swapped out from under it.
  useEffect(() => {
    if (!focus || !done.has(focus)) return;
    const next = nextStep(done, focus)?.id ?? null;
    const move = () => !document.querySelector("dialog[open]:not(.tour-welcome)") && (point(next), true);
    if (move()) return;
    setPointing(false);
    const timer = setInterval(() => move() && clearInterval(timer), 400);
    return () => clearInterval(timer);
  }, [done, focus, point]);

  useEffect(() => {
    if (progress && !progress.welcomed && !welcome.current?.open) welcome.current?.showModal();
  }, [progress]);

  if (!progress) return null;
  const count = done.size;
  const finished = count === steps.length;

  function skip(step: StepId | "intro") {
    track("onboarding_skipped", { ...analytics, step });
    // Exploring on their own, the checklist folds down to the pill so the studio has the room.
    if (step === "intro") save((current) => ({ ...current, welcomed: true, collapsed: true }));
    else point(null);
  }

  return (
    <>
      <dialog
        ref={welcome}
        className="tour-welcome"
        aria-labelledby="tour-welcome-title"
        onCancel={() => skip("intro")}
      >
        <h2 id="tour-welcome-title">This is {names}&rsquo;s rehearsal</h2>
        <p>
          We&rsquo;ve added sample photos, notes and votes so you can see how a real night looks. Nine short steps take
          you from your table card to a printed newspaper.
        </p>
        <div className="tour-actions">
          <button
            className="btn"
            onClick={() => {
              welcome.current?.close();
              save((current) => ({ ...current, welcomed: true, collapsed: false }));
              point(nextStep(done)?.id ?? null);
            }}
          >
            Start tour
          </button>
          <button
            className="link"
            onClick={() => {
              welcome.current?.close();
              skip("intro");
            }}
          >
            I&rsquo;ll explore
          </button>
        </div>
      </dialog>

      <aside
        className="tour"
        aria-label="Rehearsal checklist"
        data-pointing={pointing || undefined}
        data-tucked={(tucked && progress.collapsed) || undefined}
      >
        {progress.collapsed ? (
          <button
            className="tour-pill"
            aria-expanded="false"
            onClick={() => save((current) => ({ ...current, collapsed: false }))}
          >
            <Ring count={count} />
            {count} of {steps.length}
            <span className="sr-only"> steps done. Open the checklist</span>
          </button>
        ) : (
          <div className="tour-panel">
            <header>
              <div>
                <h2>Try every part</h2>
                <p>
                  {count} of {steps.length} done
                </p>
              </div>
              <button
                className="link"
                aria-expanded="true"
                onClick={() => save((current) => ({ ...current, collapsed: true }))}
              >
                Hide
              </button>
              <progress max={steps.length} value={count} aria-hidden="true" />
            </header>
            {studioSections.map((section) => {
              const group = steps.filter((step) => sectionOf(step.section).id === section.id);
              if (!group.length) return null;
              return (
                <section key={section.id} className="tour-phase" aria-label={section.label}>
                  <h3>{section.label}</h3>
                  <ol>
                    {group.map((step) => {
                      const i = steps.indexOf(step);
                      const ticked = done.has(step.id);
                      return (
                        <li key={step.id} className={(ticked ? "done " : "") + (focus === step.id ? "current" : "")}>
                          <span className="tour-tick" aria-hidden="true">
                            {ticked ? "✓" : i + 1}
                          </span>
                          <div>
                            <strong>
                              {step.title}
                              {ticked && <span className="sr-only"> (done)</span>}
                            </strong>
                            {!ticked && <small>{step.body}</small>}
                          </div>
                          {!ticked && (
                            <button className="link" aria-label={"Show me: " + step.title} onClick={() => point(step.id)}>
                              Show me
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}
            <ol>
              <li className={"tour-final" + (finished ? " ready" : "")}>
                <span className="tour-tick" aria-hidden="true">
                  ★
                </span>
                <div>
                  <strong>Ready for the real thing?</strong>
                  <small>
                    {finished
                      ? "Keep your settings and open your wedding to every guest."
                      : "When you're ready, Go live at the top of the studio keeps your settings."}
                  </small>
                </div>
                {finished && (
                  <button className="btn" onClick={goLive}>
                    {goLiveLabel}
                  </button>
                )}
              </li>
            </ol>
          </div>
        )}
      </aside>

      {pointing && focus && (
        <Pointer
          key={focus}
          step={steps.find((step) => step.id === focus)!}
          index={steps.findIndex((step) => step.id === focus)}
          next={() => point(nextStep(done, focus)?.id ?? null)}
          skip={() => skip(focus)}
          hide={() => setPointing(false)}
        />
      )}
    </>
  );
}

function Ring({ count }: { count: number }) {
  const turn = count / steps.length;
  return <span className="tour-ring" style={{ "--turn": turn } as CSSProperties} aria-hidden="true" />;
}

type Box = { top: number; left: number; width: number; height: number };

function Pointer({
  step,
  index,
  next,
  skip,
  hide,
}: {
  step: (typeof steps)[number];
  index: number;
  next: () => void;
  skip: () => void;
  hide: () => void;
}) {
  const [box, setBox] = useState<Box | null>();
  const caption = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 300, height: 160 });

  // Follow the target as the page scrolls, resizes or re-renders after a refresh.
  useEffect(() => {
    let frame = 0;
    let scrolled = 0;
    let last = "";
    const started = performance.now();
    const measure = () => {
      const target = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      const rect = target?.getBoundingClientRect();
      // Bring the control into view, and again if a tab switch or refresh moves it off screen.
      const away = rect && rect.width && (rect.bottom < 0 || rect.top > innerHeight);
      if (target && (!scrolled || (away && performance.now() - scrolled > 900))) {
        scrolled = performance.now();
        target.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      }
      const next = rect && rect.width ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null;
      const key = JSON.stringify(next);
      // Give the section a moment to render before saying the control isn't on screen.
      if (key !== last && (next || performance.now() - started > 600)) {
        last = key;
        setBox(next);
      }
      frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [step.target]);

  useLayoutEffect(() => {
    const element = caption.current;
    if (element) setSize({ width: element.offsetWidth, height: element.offsetHeight });
  }, [box]);

  useEffect(() => {
    caption.current?.focus({ preventScroll: true });
  }, []);

  // Using the outlined control, or clicking anywhere else, puts the pointer away.
  useEffect(() => {
    const away = (event: PointerEvent) => {
      if (!caption.current?.contains(event.target as Node)) hide();
    };
    const key = (event: KeyboardEvent) => {
      // Escape inside the table card or newspaper editor closes that dialog, not the tour.
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) skip();
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key);
    };
  }, [hide, skip]);

  if (box === undefined) return null;
  const pad = 6;
  const gap = 14;
  const margin = 16;
  let style: CSSProperties;
  if (box) {
    // Beside the control when there's room, so the caption doesn't cover the fields under it.
    // The checklist sidebar takes the right edge of wide screens.
    const right = document.querySelector(".tour-panel")?.getBoundingClientRect().left ?? innerWidth;
    const beside = box.left + box.width + pad + gap;
    const before = box.left - pad - gap - size.width;
    const edge = Math.min(right, innerWidth);
    const level = Math.min(Math.max(margin, box.top), innerHeight - size.height - margin);
    const sideways = step.placement !== "stack";
    if (sideways && beside + size.width <= edge - margin) style = { top: level, left: beside };
    else if (sideways && before >= margin) style = { top: level, left: before };
    else {
      const below = box.top + box.height + pad + gap;
      const top =
        below + size.height < innerHeight - margin || box.top < size.height + gap + margin
          ? Math.min(below, innerHeight - size.height - margin)
          : box.top - pad - gap - size.height;
      // Line up with the control's right edge when it is in a side column, so the caption stays over it.
      const start = step.placement === "stack" ? box.left + box.width - size.width : box.left;
      const left = Math.min(Math.max(margin, start), edge - size.width - margin);
      style = { top: Math.min(Math.max(margin, top), innerHeight - size.height - margin), left };
    }
  } else style = { bottom: margin * 2, left: "50%", transform: "translateX(-50%)" };

  return (
    <>
      {box ? (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: box.top - pad,
            left: box.left - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
          }}
        />
      ) : (
        <div className="tour-dim" aria-hidden="true" />
      )}
      <div
        ref={caption}
        className="tour-caption"
        role="dialog"
        aria-labelledby="tour-caption-title"
        aria-describedby="tour-caption-body"
        tabIndex={-1}
        style={style}
      >
        <small>
          Step {index + 1} of {steps.length}
        </small>
        <strong id="tour-caption-title">{step.title}</strong>
        <p id="tour-caption-body">
          {box ? step.caption : step.caption + " (It isn't on this screen yet. Try again in a moment.)"}
        </p>
        <div className="tour-actions">
          <button className="btn" onClick={next}>
            Next
          </button>
          <button className="link" onClick={skip}>
            Skip
          </button>
        </div>
      </div>
    </>
  );
}
