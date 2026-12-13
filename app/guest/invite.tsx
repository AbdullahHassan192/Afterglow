"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { joinPath } from "./shared";

export function InviteCard({
  token,
  mode,
  names,
}: {
  token: string;
  names?: string;
  mode: "Demo" | "Rehearsal" | "Wedding Edition";
}) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [loopback, setLoopback] = useState(false);

  useEffect(() => {
    let active = true;
    const link = new URL(joinPath(token), location.origin);
    setUrl(link.href);
    setLoopback(["localhost", "127.0.0.1", "[::1]"].includes(link.hostname));
    setQr("");
    setStatus("");
    QRCode.toDataURL(link.href, { width: 1024, margin: 4, errorCorrectionLevel: "M" })
      .then((data) => {
        if (active) setQr(data);
      })
      .catch(() => {
        if (active) setStatus("We couldn't draw the QR code. Use the guest link.");
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="invite-card">
      <div className="invite-code">
        {qr && <img alt={mode + " guest QR code"} src={qr} width={158} height={158} />}
        <strong>{mode}</strong>
      </div>
      <div className="invite-link">
        <label>
          Guest link <input type="url" value={url} readOnly onFocus={(event) => event.target.select()} />
        </label>
        <div className="invite-actions">
          <button
            type="button"
            className="link"
            disabled={!url}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setStatus("Guest link copied.");
              } catch {
                setStatus("Select and copy the guest link above.");
              }
            }}
          >
            Copy guest link
          </button>
          {url && (
            <a className="link" href={url} target="_blank" rel="noreferrer">
              Open guest page
            </a>
          )}
        </div>
        {qr && (
          <div className="invite-actions">
            <a download={"guestpaper-" + mode.toLowerCase() + "-qr.png"} className="link" href={qr}>
              Download QR image
            </a>
            {names && (
              <button className="link" onClick={() => window.print()}>
                Print table card
              </button>
            )}
          </div>
        )}
        {names && qr && (
          <div className="print-card">
            <strong>{mode}</strong>
            <h2>{names}</h2>
            <p>Make the front page</p>
            <img src={qr} alt="" />
            <p>Scan, choose a photo and tell us the story.</p>
            <small>{url}</small>
          </div>
        )}
        {loopback && (
          <p>
            This address only works on this computer. Use the deployed app or a local network address to scan from
            a phone.
          </p>
        )}
        {status && <p role="status">{status}</p>}
      </div>
    </div>
  );
}
