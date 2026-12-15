"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { AnalyticsContext } from "../analytics/events";
import { CopyLink } from "./studio-chrome";

// The helper's private review link, shown in full with a copy button, and as a QR code so the helper can
// open it on their phone straight from this screen.
export function ReviewLink({ token, analytics, revoke, busy }: {
  token: string;
  analytics: AnalyticsContext;
  revoke: () => void;
  busy: boolean;
}) {
  const path = "/review#" + token;
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  useEffect(() => {
    const href = new URL(path, location.origin).href;
    setUrl(href);
    let active = true;
    QRCode.toDataURL(href, { width: 320, margin: 2, errorCorrectionLevel: "M" })
      .then((image) => { if (active) setQr(image); })
      .catch(() => {});
    return () => { active = false; };
  }, [path]);
  return (
    <div className="review-link">
      <div>
        <div className="review-link-url">
          <input readOnly value={url} aria-label="Private review link" onFocus={(event) => event.currentTarget.select()} />
          <CopyLink path={path} label="Copy" analytics={analytics} action="copy_moderator" />
        </div>
        <p className="sync">Send it only to someone you trust. Anyone with this link can approve and edit photos.</p>
        <div className="review-link-actions">
          <a className="link" href={path} target="_blank" rel="noreferrer">Open review page</a>
          <button className="btn danger small" disabled={busy} onClick={revoke}>
            Revoke access
          </button>
        </div>
      </div>
      {qr && (
        <figure>
          <img src={qr} alt="QR code for the private review link" width={128} height={128} />
          <figcaption>Scan to open on a phone</figcaption>
        </figure>
      )}
    </div>
  );
}
