"use client";

import { useState } from "react";
import { Toggle } from "../ui/controls";

// Sample photos, notes and votes help a couple see a full night before guests arrive. A rehearsal starts
// without them. On a live wedding they turn off for good when the first guest sends something, and they
// never show after the wedding day starts.
export function SampleContentSwitch({
  on,
  live,
  hasGuests,
  weddingDate,
  set,
}: {
  on: boolean;
  live: boolean;
  hasGuests: boolean;
  weddingDate?: string;
  set: (show: boolean) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const dayOf = !!weddingDate && weddingDate <= new Date().toISOString().slice(0, 10);
  const locked = live && (hasGuests || dayOf);
  async function change(show: boolean) {
    setError("");
    try {
      await set(show);
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : "Couldn't change this setting. Try again.");
    }
  }
  // A live wedding that can't show samples any more has nothing to switch.
  if (locked && !on) return null;
  return (
    <div className="sample-switch" data-tour="samples">
      <Toggle
        checked={on}
        onChange={(show) => void change(show)}
        label="Sample content"
        description={on ? "On. Only you can see it" : "Off. Turn on to preview examples"}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
