"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { track } from "../analytics/browser";
import { LiveDemo, startLiveDemo } from "../home-live-demo";
import { liveDemoSample, liveDemoWedding } from "./sample";

const DemoInvite = dynamic(() => import("../guest/demo-invite"), {
  loading: () => <p role="status" className="demo-loading">Loading the QR demo…</p>,
});
type Panel = { kind: "live"; attempt: ReturnType<typeof startLiveDemo> } | { kind: "qr" };

export default function DemoLauncher({ homepage = false }: { homepage?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const visitor = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;
  const placement = homepage ? "hero" : "demo";

  useLayoutEffect(() => {
    if (panel && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      dialog.current.scrollTop = 0;
    }
  }, [panel]);

  function open(kind: Panel["kind"]) {
    track("home_cta_clicked", { ...visitor, cta: kind === "live" ? "solo_demo" : "qr_demo", placement });
    setPanel(kind === "live" ? { kind, attempt: startLiveDemo() } : { kind });
  }

  return (
    <>
      <div className="live-actions">
        <button className="btn live-primary" onClick={() => open("live")}>Try the live demo</button>
        {homepage && <Link className="link" href="#samples" onClick={() => {
          track("sample_issue_opened", { ...visitor, placement, sample_id: liveDemoSample });
        }}>See a sample newspaper</Link>}
      </div>
      <button className="link live-qr" onClick={() => open("qr")}>Try on two devices</button>
      <dialog ref={dialog} aria-label="Try a sample wedding"
        className={panel?.kind === "live" ? "live-dialog" : undefined}
        onClose={(event) => { if (event.target === event.currentTarget) setPanel(undefined); }}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        {panel && (
          <div className="panel">
            <div className="sample-bar">
              <strong>{liveDemoWedding.couple}</strong>
              <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
            </div>
            {panel.kind === "live" ? <LiveDemo attempt={panel.attempt} onOpenPaper={() => {
              track("sample_pdf_opened", { ...visitor, placement: "demo", sample_id: liveDemoSample });
            }} /> : <DemoInvite sample={liveDemoSample} />}
          </div>
        )}
      </dialog>
    </>
  );
}
