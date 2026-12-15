import { guestNotes } from "./sample";

// A slow wire-service ticker of the notes guests leave. The second copy only closes the loop, so screen readers skip it.
export function NoteTicker() {
  const items = (hidden: boolean) =>
    guestNotes.map(({ note, by }) => (
      <li key={note} aria-hidden={hidden || undefined}>
        <q>{note}</q> <span>{by}</span>
      </li>
    ));
  return (
    <section className="ticker" aria-label="Notes from guests at a sample wedding">
      <span className="ticker-label" aria-hidden="true">Guest notes</span>
      <div className="ticker-window">
        <ul className="ticker-track">
          {items(false)}
          {items(true)}
        </ul>
      </div>
    </section>
  );
}
