"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "../analytics/browser";
import type { AnalyticsContext, EventProperties } from "../analytics/events";
import { editionPrice } from "../checkout/offer";
import { expiryLine, sectionOf, studioSections, type StudioView } from "./sections";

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
}: {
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
      {!live && goLive && (
        <button className="btn" disabled={busy} onClick={goLive} data-tour="go-live">
          {busy ? "Opening checkout…" : goLiveLabel}
        </button>
      )}
    </header>
  );
}

export function StudioNav({ view, go }: { view: StudioView; go: (view: StudioView) => void }) {
  const current = sectionOf(view);
  const nav = useRef<HTMLElement>(null);
  // On phones the rows scroll sideways. Keep the open section and view in sight.
  useEffect(() => {
    for (const item of nav.current?.querySelectorAll<HTMLElement>("[aria-current]") ?? [])
      item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [view]);
  return (
    <nav className="studio-nav" aria-label="Studio" ref={nav}>
      <div className="studio-sections">
        {studioSections.map((section) => (
          <button
            key={section.id}
            aria-current={section.id === current.id ? "true" : undefined}
            onClick={() => go(section.views[0][0])}
          >
            {section.label}
          </button>
        ))}
      </div>
      {current.views.length > 1 && (
        <div className="studio-views" aria-label={current.label}>
          {current.views.map(([id, label]) => (
            <button key={id} aria-current={id === view ? "page" : undefined} onClick={() => go(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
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
  const [status, setStatus] = useState("");
  return (
    <div className="copy-link" key={path}>
      <button
        className="link"
        onClick={async () => {
          const value = prefix + new URL(path, location.origin).href;
          try {
            await navigator.clipboard.writeText(value);
            if (analytics && action) track("invite_action_completed", { ...analytics, action });
            setStatus("Copied");
            setTimeout(() => setStatus(""), 3000);
          } catch {
            window.prompt("Select and copy", value);
          }
        }}
      >
        {label}
      </button>{" "}
      <small role="status">{status}</small>
    </div>
  );
}
