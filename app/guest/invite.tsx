"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { TableCard } from "./table-card";
import { track } from "../analytics/browser";
import { withGuestSource, type AnalyticsContext } from "../analytics/events";
import { joinPath } from "./shared";
import { tourSignal } from "../studio/tour/steps";

export function InviteCard({
  token,
  mode,
  names,
  newspaper,
  dateline,
  alias,
  weddingId,
  analytics,
  extra,
}: {
  // More tools shown beside the card, under its own actions.
  extra?: React.ReactNode;
  token: string;
  names?: string;
  newspaper?: string;
  // The date and venue from Details, printed under the names.
  dateline?: string;
  alias?: string;
  weddingId?: string;
  analytics?: AnalyticsContext;
  mode: "Rehearsal" | "Live";
}) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    let active = true;
    const path = alias ? "/w/" + alias : joinPath(token);
    const link = new URL(withGuestSource(path, "copied_link"), location.origin);
    const qrLink = new URL(withGuestSource(path, "table_card"), location.origin);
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

  const actions = (
    <div className="invite-link">
      <div className="actions">
        <button
          type="button"
          className="btn secondary small"
          disabled={!url}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              if (analytics) track("invite_action_completed", { ...analytics, action: "copy_guest_link" });
              setStatus("Guest link copied.");
            } catch {
              window.prompt("Select and copy the guest link", url);
            }
          }}
        >
          {status === "Guest link copied." ? "Copied" : "Copy guest link"}
        </button>
        <span role="status" className="sr-only">
          {status}
        </span>
        {qr && (
          <a
            download={"afterglow-" + mode.toLowerCase() + "-qr.png"}
            className="btn secondary small"
            href={qr}
            onClick={() => {
              tourSignal("card-printed");
              if (analytics) track("invite_action_completed", { ...analytics, action: "download_qr" });
            }}
          >
            Download QR image
          </a>
        )}
      </div>
      {url && (
        <a className="link" href={url} target="_blank" rel="noreferrer" data-tour="guest-link">
          Open guest page
        </a>
      )}
      {qrError && <p role="alert">{qrError}</p>}
    </div>
  );

  if (!qr || !names) return <div className="invite-card">{actions}</div>;
  return (
    <TableCard
      names={names}
      newspaper={newspaper}
      dateline={dateline}
      weddingId={weddingId ?? token}
      qr={qr}
      url={url}
      rehearsal={mode === "Rehearsal"}
      onOpen={() => {
        if (analytics) track("invite_action_completed", { ...analytics, action: "open_table_card" });
      }}
    >
      {actions}
      {extra}
    </TableCard>
  );
}
