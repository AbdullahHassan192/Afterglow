"use client";

import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";

type Options = {
  title: string;
  message?: string;
  // The label on the button that goes ahead, such as "Remove page".
  confirm: string;
  cancel?: string;
};

// The app's own confirmation dialog, in place of the browser's confirm(). Resolves to true when
// the person goes ahead, and false when they cancel, press Escape or click outside.
export function confirmAction(options: Options): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const finish = (answer: boolean) => {
      resolve(answer);
      // Unmount after the click that closed it has finished.
      setTimeout(() => {
        root.unmount();
        host.remove();
      });
    };
    root.render(<ConfirmDialog {...options} finish={finish} />);
  });
}

function ConfirmDialog({ title, message, confirm, cancel = "Cancel", finish }: Options & { finish: (answer: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef(false);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => opener?.focus?.();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      onClose={() => finish(answer.current)}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself, outside its box.
        const box = dialog.current?.getBoundingClientRect();
        if (event.target === dialog.current && box && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom))
          dialog.current?.close();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      {message && <p>{message}</p>}
      <div className="actions">
        <button type="button" className="btn secondary" autoFocus onClick={() => dialog.current?.close()}>
          {cancel}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            answer.current = true;
            dialog.current?.close();
          }}
        >
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
