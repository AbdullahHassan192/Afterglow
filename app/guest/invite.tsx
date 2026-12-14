"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { TableCard } from "./table-card";
import { track, useAnalyticsView } from "../analytics/browser";
import { withGuestSource, type AnalyticsContext } from "../analytics/events";
import { joinPath } from "./shared";
import { tourSignal } from "../studio/tour/steps";

export function InviteCard({
  token,
  mode,
  names,
  newspaper,
  alias,
  weddingId,
  analytics,
}: {
  token: string;
  names?: string;
  newspaper?: string;
  alias?: string;
  weddingId?: string;
  analytics?: AnalyticsContext;
  mode: "Demo" | "Rehearsal" | "Wedding Edition";
}) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [qrError, setQrError] = useState("");
  useAnalyticsView(
    "qr_demo_invite_ready",
    analytics ?? {},
    mode === "Demo" && !!qr && (analytics?.room_id ?? false),
  );

  useEffect(() => {
    let active = true;
    const path = alias ? "/w/" + alias : joinPath(token);
    const link = new URL(withGuestSource(path, mode === "Demo" ? "demo" : "copied_link"), location.origin);
    const qrLink = new URL(withGuestSource(path, mode === "Demo" ? "demo" : "table_card"), location.origin);
    setUrl(link.href);
    setQr("");
    setQrError("");
    setStatus("");
    QRCode.toDataURL(qrLink.href, { width: 1024, margin: 4, errorCorrectionLevel: "M" })
      .then((data) => {
        if (active) setQr(data);
      })
      .catch(() => {
        if (active) setQrError("Could not draw the QR code. Use the guest link.");
      });
    return () => {
      active = false;
    };
  }, [token, alias, mode]);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="invite-card">
      <div className="invite-code" data-tour="guest-qr">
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
                if (analytics) track("invite_action_completed", { ...analytics, action: "copy_guest_link" });
                setStatus("Guest link copied.");
              } catch {
                setStatus("Select and copy the guest link above.");
              }
            }}
          >
            {status === "Guest link copied." ? "Copied" : "Copy guest link"}
          </button>
          <span role="status" className={status === "Guest link copied." ? "sr-only" : "copy-status"}>
            {status}
          </span>
          {url && (
            <a className="link" href={url} target="_blank" rel="noreferrer">
              Open guest page
            </a>
          )}
        </div>
        {qr && (
          <div className="invite-actions">
            <a
              download={"guestpaper-" + mode.toLowerCase() + "-qr.png"}
              className="link"
              href={qr}
              onClick={() => {
                tourSignal("card-printed");
                if (analytics) track("invite_action_completed", { ...analytics, action: "download_qr" });
              }}
            >
              Download QR image
            </a>
          </div>
        )}
        {qrError && <p role="alert">{qrError}</p>}
        {names && qr && (
          <TableCard
            names={names}
            newspaper={newspaper}
            weddingId={weddingId ?? token}
            qr={qr}
            url={url}
            rehearsal={mode === "Rehearsal"}
            onOpen={() => {
              if (analytics) track("invite_action_completed", { ...analytics, action: "open_table_card" });
            }}
          />
        )}
      </div>
    </div>
  );
}
