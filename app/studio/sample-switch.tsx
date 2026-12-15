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
  return (
    <div className="sample-switch" data-tour="samples">
      <Toggle
        checked={on}
        disabled={locked && !on}
        onChange={(show) => void change(show)}
        label="Show sample content"
        description={
          on
            ? "Example photos, notes and votes marked Sample are showing. Guests never see them. Turn this off to see only what your guests send."
            : "Add example photos, notes and votes to preview your projector and newspaper. Guests never see them."
        }
      />
      {locked && !on && (
        <p className="sync">
          {hasGuests ? "Sample content is off now that guests are sending photos and notes." : "Sample content is off from your wedding day."}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
