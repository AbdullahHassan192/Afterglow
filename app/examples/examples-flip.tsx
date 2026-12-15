"use client";

import { track } from "../analytics/browser";
import { FlipExamples } from "../landing/flip-examples";
import "../landing/landing.css";

// The same example cards as the homepage: flip through one in place, or read it online.
export function ExamplesFlip() {
  return (
    <div className="front examples-page">
      <FlipExamples
        heading={false}
        onOpen={(sample_id, placement) =>
          track("sample_issue_opened", { actor_role: "visitor", surface: "home", mode: "marketing", sample_id, placement })
        }
      />
    </div>
  );
}
