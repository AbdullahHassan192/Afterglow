"use client";

import { useEffect } from "react";
import { Composer, type ComposerProps } from "../composer";
import { tourSignal } from "./tour/steps";
import "../workshop.css";

// After the wedding → Newspaper: the page editor, open in the page rather than in a pop-up.
export function NewspaperEditor(props: ComposerProps) {
  useEffect(() => tourSignal("newspaper-opened"), []);
  return (
    <section className="workshop newspaper-inline" aria-label="Newspaper editor" data-tour="newspaper">
      <Composer {...props} />
    </section>
  );
}
