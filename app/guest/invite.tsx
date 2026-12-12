"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { rehearsalLimit, type GuestStory } from "./shared";

export type StorySummary = Omit<GuestStory, "photo_path"> & { photo?: string };

export function InviteCard({ token, mode }: { token: string; mode: "Demo" | "Rehearsal" }) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [loopback, setLoopback] = useState(false);

  useEffect(() => {
    let active = true;
    const link = new URL("/join/" + token, location.origin);
    setUrl(link.href);
    setLoopback(["localhost", "127.0.0.1", "[::1]"].includes(link.hostname));
    setQr("");
    setStatus("");
    QRCode.toDataURL(link.href, { width: 384, margin: 4, errorCorrectionLevel: "M" })
      .then(data => { if (active) setQr(data); })
      .catch(() => { if (active) setStatus("We couldn't draw the QR code. Use the guest link."); });
    return () => { active = false; };
  }, [token]);

  return <div className="invite-card">
    <div className="invite-code">
      {qr && <img alt={mode + " guest QR code"} src={qr} width={158} height={158} />}
      <strong>{mode}</strong>
    </div>
    <div className="invite-link">
      <label>Guest link <input type="url" value={url} readOnly onFocus={event => event.target.select()} /></label>
      <div className="invite-actions">
        <button type="button" className="link" disabled={!url} onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setStatus("Guest link copied.");
          } catch {
            setStatus("Select and copy the guest link above.");
          }
        }}>Copy guest link</button>
        {url && <a className="link" href={url} target="_blank" rel="noreferrer">Open guest page</a>}
      </div>
      {loopback && <p>This address only works on this computer. Use the deployed app or a local network address to scan from a phone.</p>}
      {status && <p role="status">{status}</p>}
    </div>
  </div>;
}

export function StoryList({ stories, refresh, busy }: { stories: StorySummary[]; refresh: () => void; busy: boolean }) {
  const pending = stories.filter(story => story.status === "pending");
  return <section className="invite-stories">
    <div className="invite-stories-title">
      <h3>Pending stories</h3>
      <button type="button" className="link" disabled={busy} onClick={refresh}>Refresh</button>
    </div>
    <p className="invite-count" aria-live="polite">{stories.length} of {rehearsalLimit} test submissions used</p>
    {!pending.length ? <p>Send a story from the guest page to see it here.</p> :
      <ul>{pending.map(story => <li key={story.id}>
        {story.photo && <img src={story.photo} alt="" loading="lazy" referrerPolicy="no-referrer" width={74} height={66} />}
        <div><strong>{story.headline}</strong>
          {story.caption && <p>{story.caption}</p>}
          {story.byline && <small>By {story.byline}</small>}
        </div>
      </li>)}</ul>}
  </section>;
}
