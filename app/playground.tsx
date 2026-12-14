"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Composer, type ComposerProps } from "./composer";
import { tourSignal } from "./studio/tour/steps";
import "./workshop.css";

// The studio's newspaper editor, opened in a dialog. Section E of the first-run plan moves it into the page.
export function HostComposer(props: ComposerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="btn red"
        data-tour="newspaper"
        onClick={() => {
          tourSignal("newspaper-opened");
          setOpen(true);
        }}
      >
        Design each page
      </button>
      {open && <NewspaperDialog host={props} close={() => setOpen(false)} />}
    </>
  );
}

function NewspaperDialog({ host, close }: { host: ComposerProps; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted, mount] = useState(false);
  useEffect(() => mount(true), []);
  useEffect(() => {
    if (!mounted) return;
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }, [mounted]);
  if (!mounted) return null;
  return createPortal(
    <dialog ref={dialog} className="workshop" onClose={close} aria-label="Wedding studio">
      <div className="workshop-bar">
        <strong>Newspaper editor</strong>
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
      <Composer entries={host.entries} pub={host.pub} cover={host.cover} votes={host.votes} partners={host.partners} />
    </dialog>,
    document.body,
  );
}
