"use client";

import { get, set } from "idb-keyval";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { track } from "../../analytics/browser";
import type { AnalyticsContext } from "../../analytics/events";
import {
  completed,
  coreSteps,
  nextStep,
  optionalSteps,
  onTourSignal,
  questionSignature,
  steps,
  type StepId,
  type TourSection,
  type TourSignal,
  type TourState,
} from "./steps";
import "./tour.css";

type Progress = {
  signals: TourSignal[];
  baselineQuestions: string;
  welcomed: boolean;
  collapsed: boolean;
  reported: StepId[];
};

const progressKey = (weddingId: string) => "afterglow:tour:" + weddingId;
// The table card editor keeps its design under this key once it has been saved.
const cardKey = (weddingId: string) => "afterglow:card:" + weddingId;
const narrow = () => typeof window !== "undefined" && matchMedia("(max-width: 1099px)").matches;
const calm = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Tour({
  weddingId,
  roomId,
  wedding,
  questions,
  stories,
  show,
  goLive,
  goLiveLabel,
  samples,
}: Omit<TourState, "signals" | "baselineQuestions"> & {
  weddingId: string;
  roomId: string;
  show: (section: TourSection) => void;
  goLive: () => void;
  goLiveLabel: string;
  // A rehearsal opens with sample content. The checklist offers to remove it once the steps are done.
  samples: { on: boolean; set: (show: boolean) => Promise<void> };
}) {
  const [sampleError, setSampleError] = useState("");
  const { on: samplesOn, set: setSamples } = samples;
  const showSamples = useCallback(
    (show: boolean) => {
      if (samplesOn === show) return;
      setSampleError("");
      setSamples(show).catch(() => setSampleError("Couldn't change the sample content. Use the Sample content switch next to Go live."));
    },
    [samplesOn, setSamples],
  );
  const [progress, setProgress] = useState<Progress>();
  // The step the tour is guiding, and whether its pointer is on screen. Clicking the outlined
  // control hides the pointer but keeps following the step, so it can move on when it's done.
  const [focus, setFocus] = useState<StepId | null>(null);
  const [pointing, setPointing] = useState(false);
  const analytics = useMemo<AnalyticsContext>(
    () => ({
      mode: "rehearsal",
      actor_role: "host",
      surface: "studio",
      onboarding_version: "host_rehearsal_v2",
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
  const fillSamples = useRef(showSamples);
  useEffect(() => {
    fillSamples.current = showSamples;
  }, [showSamples]);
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
        welcomed: true,
        collapsed: narrow(),
        reported: [],
      };
      if (card && !loaded.signals.includes("card-saved")) loaded.signals = [...loaded.signals, "card-saved"];
      // On a return visit the checklist starts folded to one line, so the studio has the room.
      const seen = "afterglow:tour-seen:" + weddingId;
      if (saved?.welcomed && !sessionStorage.getItem(seen)) loaded.collapsed = true;
      sessionStorage.setItem(seen, "1");
      setProgress(loaded);
      // The first time the rehearsal opens, fill it with sample photos, notes and votes so the studio
      // shows what a real night looks like. The Sample content switch next to Go live turns them off.
      if (!saved) {
        void set(progressKey(weddingId), loaded).catch(() => {});
        fillSamples.current(true);
      }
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
    // Check once this update's effects have run, so a dialog opening in the same update counts (the
    // checklist renders above the views, so its effects run before theirs). One dialog can close as
    // the next opens (the review moves on to the next photo), so after a dialog, wait for two clear checks.
    let waited = false;
    let clear = 0;
    const check = () => {
      if (document.querySelector("dialog[open]")) {
        waited = true;
        clear = 0;
        setPointing(false);
        return;
      }
      if (waited && ++clear < 2) return;
      clearTimeout(first);
      clearInterval(timer);
      point(next);
    };
    const first = setTimeout(check, 0);
    const timer = setInterval(check, 300);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [done, focus, point]);

  if (!progress) return null;
  const count = coreSteps.filter((step) => done.has(step.id)).length;
  const total = coreSteps.length;
  const finished = count === total;
  const upcoming = nextStep(done);
  const open = !progress.collapsed;

  function skip(step: StepId) {
    track("onboarding_skipped", { ...analytics, step });
    point(null);
  }

  return (
    <>
      <aside className="tour" aria-label="Rehearsal checklist" data-open={open || undefined}>
        <header className="tour-head">
          <Ring count={count} />
          <div className="tour-head-text">
            <h2>Try it with your phone</h2>
            <p>
              {count} of {total} done
            </p>
          </div>
          {!open && upcoming && (
            <button className="btn secondary tour-next" aria-label={"Show me: " + upcoming.title} onClick={() => point(upcoming.id)}>
              Next: {upcoming.title}
            </button>
          )}
          <button
            className="link"
            aria-expanded={open}
            onClick={() => save((current) => ({ ...current, collapsed: open }))}
          >
            {open ? "Hide steps" : "Show all steps"}
          </button>
        </header>
        {open && (
          <div className="tour-panel">
            {(
              [
                ["Try it", coreSteps],
                ["Make it yours (optional)", optionalSteps],
              ] as const
            ).map(([label, group]) => (
              <section key={label} className="tour-phase" aria-label={label}>
                <h3>{label}</h3>
                <ol>
                  {group.map((step, i) => {
                    const ticked = done.has(step.id);
                    return (
                      <li key={step.id} className={(ticked ? "done " : "") + (focus === step.id ? "current" : "")}>
                        <span className="tour-tick" aria-hidden="true">
                          {ticked ? "✓" : step.optional ? "+" : i + 1}
                        </span>
                        <strong>
                          {step.title}
                          {ticked && <span className="sr-only"> (done)</span>}
                        </strong>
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
            ))}
            {finished && (
              <div className="tour-final">
                {samples.on && (
                  <div>
                    <strong>Remove the sample content</strong>
                    <small>
                      Photos, notes and votes marked Sample are examples. The Sample content switch next to Go live
                      brings them back.
                    </small>
                    {sampleError && <small role="alert">{sampleError}</small>}
                    <button className="btn secondary" onClick={() => showSamples(false)}>
                      Remove samples
                    </button>
                  </div>
                )}
                <div>
                  <strong>Ready for the real thing?</strong>
                  <small>Keep your settings and open your wedding to every guest.</small>
                  <button className="btn" onClick={goLive}>
                    {goLiveLabel}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>

      {pointing && focus && (
        <Pointer
          key={focus}
          step={steps.find((step) => step.id === focus)!}
          index={coreSteps.findIndex((step) => step.id === focus)}
          total={total}
          next={() => point(nextStep(done, focus)?.id ?? null)}
          tip={(id) => point(id)}
          skip={() => skip(focus)}
          hide={() => setPointing(false)}
        />
      )}
    </>
  );
}

function Ring({ count }: { count: number }) {
  const turn = count / coreSteps.length;
  return <span className="tour-ring" style={{ "--turn": turn } as CSSProperties} aria-hidden="true" />;
}

type Box = { top: number; left: number; width: number; height: number };

function Pointer({
  step,
  index,
  total,
  next,
  tip,
  skip,
  hide,
}: {
  step: (typeof steps)[number];
  index: number;
  total: number;
  next: () => void;
  tip: (step: StepId) => void;
  skip: () => void;
  hide: () => void;
}) {
  const [box, setBox] = useState<Box | null>();
  const caption = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 300, height: 160 });
  // On a phone the couple can't scan their own screen, so some steps point somewhere else.
  const [compact] = useState(narrow);
  const target = (compact && step.narrow?.target) || step.target;
  const caption_ = (compact && step.narrow?.caption) || step.caption;

  // Follow the target as the page scrolls, resizes or re-renders after a refresh.
  useEffect(() => {
    let frame = 0;
    let scrolled = 0;
    let last = "";
    const started = performance.now();
    const measure = () => {
      const element = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
      const rect = element?.getBoundingClientRect();
      // Bring the control into view, and again if a tab switch or refresh moves it off screen.
      const away = rect && rect.width && (rect.bottom < 0 || rect.top > innerHeight);
      if (element && (!scrolled || (away && performance.now() - scrolled > 900))) {
        scrolled = performance.now();
        element.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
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
  }, [target]);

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
    const right = innerWidth;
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
        <small>{step.optional ? "Optional" : `Step ${index + 1} of ${total}`}</small>
        <strong id="tour-caption-title">{step.title}</strong>
        <p id="tour-caption-body">
          {box ? caption_ : caption_ + " (It isn't on this screen yet. Try again in a moment.)"}
        </p>
        {step.tip && (
          <p className="tour-tip">
            {step.tip.text}{" "}
            <button className="link" onClick={() => tip(step.tip!.step)}>
              {steps.find((item) => item.id === step.tip!.step)!.title}
            </button>
          </p>
        )}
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
