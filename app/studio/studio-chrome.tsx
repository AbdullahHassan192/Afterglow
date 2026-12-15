"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { track } from "../analytics/browser";
import type { AnalyticsContext, EventProperties } from "../analytics/events";
import { editionPrice } from "../checkout/offer";
import { expiryLine, studioViews, type StudioView } from "./sections";

export const goLiveLabel = "Go live: " + editionPrice;

// Couple names, a rehearsal or live badge with its expiry or date and limits, and the Go live button.
export function StudioHeader({
  names,
  live,
  expiresAt,
  date,
  goLive,
  busy,
  usage,
  extra,
}: {
  // Shown beside the Go live button, such as the sample content switch.
  extra?: ReactNode;
  names: string;
  live: boolean;
  expiresAt?: string | null;
  date?: string;
  goLive?: () => void;
  busy?: boolean;
  // How much of the rehearsal's limit real guests have used, e.g. "3 of 5 photos used".
  usage?: string;
}) {
  // Render the relative expiry after mounting so the server and browser agree on "today".
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const detail = !live && expiresAt && now ? expiryLine(expiresAt, now) : date;
  return (
    <header className="studio-head">
      <div>
        <h1>{names}</h1>
        <p>
          <span className={"studio-badge" + (live ? " live" : "")}>{live ? "Live" : "Rehearsal"}</span>
          {detail && <span>{detail}</span>}
          {usage && <span>{usage}</span>}
        </p>
      </div>
      {(extra || (!live && goLive)) && (
        <div className="studio-head-actions">
          {extra}
          {!live && goLive && (
            <button className="btn" disabled={busy} onClick={goLive} data-tour="go-live">
              {busy ? "Opening checkout…" : goLiveLabel}
            </button>
          )}
        </div>
      )}
    </header>
  );
}

export function StudioNav({ view, go }: { view: StudioView; go: (view: StudioView) => void }) {
  const nav = useRef<HTMLElement>(null);
  // On phones the row scrolls sideways. Keep the open view in sight.
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [view]);
  return (
    <nav className="studio-nav tabs" aria-label="Studio" ref={nav}>
      {studioViews.map(([id, label]) => (
        <button key={id} aria-current={id === view ? "page" : undefined} onClick={() => go(id)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

// Keep the open view in the address so a refresh or a shared link returns to it. Each view is a
// history entry, so the browser's Back and Forward buttons move between views.
export function useStudioView(initial: StudioView, read: (hash: string) => StudioView | undefined) {
  const [view, setView] = useState<StudioView>(initial);
  const first = useRef(initial);
  useEffect(() => {
    const sync = () => setView(read(location.hash) ?? first.current);
    const saved = read(location.hash);
    if (saved) setView(saved);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [read]);
  const go = (next: StudioView) => {
    setView(next);
    if (location.hash !== "#" + next) history.pushState(null, "", "#" + next);
    window.scrollTo(0, 0);
  };
  return [view, go, setView] as const;
}

export function CopyLink({
  path,
  label,
  prefix = "",
  analytics,
  action,
}: {
  path: string;
  label: string;
  prefix?: string;
  analytics?: AnalyticsContext;
  action?: EventProperties<"invite_action_completed">["action"];
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-link" key={path}>
      <button
        className="btn secondary small"
        data-copied={copied || undefined}
        onClick={async () => {
          const value = prefix + new URL(path, location.origin).href;
          try {
            await navigator.clipboard.writeText(value);
            if (analytics && action) track("invite_action_completed", { ...analytics, action });
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {
            window.prompt("Select and copy", value);
          }
        }}
      >
        {/* The button keeps its width: the label and "Copied" share one grid cell. */}
        <span className="copy-label" aria-hidden={copied}>{label}</span>
        <span className="copy-done" aria-hidden={!copied}>Copied ✓</span>
      </button>
      <span className="sr-only" role="status">{copied ? "Copied" : ""}</span>
    </div>
  );
}
