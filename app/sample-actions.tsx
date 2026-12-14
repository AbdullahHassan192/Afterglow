"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { track } from "./analytics/browser";
import type { SampleName } from "./guest/shared";

const Keepsake = dynamic(() => import("./keepsake/preview"), {
  ssr: false,
  loading: () => <button className="btn live-primary" disabled>Loading newspaper editor…</button>,
});

export function SampleActions({ sample, read, placement = "examples" }: {
  sample: SampleName;
  read?: boolean;
  placement?: "examples" | "demo";
}) {
  const event = { actor_role: "visitor", surface: "home", mode: "marketing", placement, sample_id: sample } as const;
  return (
    <div className="site-actions">
      <Keepsake sample={sample} trigger={read ? "Customize this edition" : "Make a sample newspaper"} />
      <a className="link" href={`/api/sample/${sample}`} target="_blank" rel="noreferrer"
        onClick={() => track("sample_pdf_opened", event)}>Open the sample PDF</a>
      {read && <Link className="link" href={`/examples/${sample}`} onClick={() => track("sample_issue_opened", event)}>
        Read online
      </Link>}
    </div>
  );
}
