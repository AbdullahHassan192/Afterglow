"use client";

import { useState, type ReactNode } from "react";
import { ScreenControls } from "../guest/inbox";
import type { GuestRoom, Inbox, ScreenChange } from "../guest/shared";
import type { ProjectorAppearance } from "../guest/presentation";
import { Select } from "../ui/select";
import { ProjectorSettings } from "./presentation-settings";

type Scene = NonNullable<GuestRoom["screen_scene"]>;

// The right half of Reception: a live preview and the everyday controls, with the rest under
// "More projector options". Both studios use it; they differ only in how each change is saved.
export function ProjectorPanel({
  inbox,
  preview,
  title,
  room,
  update,
  saveStyle,
  setInterval,
  setScene,
  step,
  more,
}: {
  inbox: Inbox;
  preview: string;
  title: string;
  room: Pick<GuestRoom, "id" | "screen_interval" | "screen_scene" | "projector_style">;
  update: (change: ScreenChange) => Promise<void>;
  saveStyle: (settings: ProjectorAppearance) => Promise<void>;
  setInterval: (seconds: number) => Promise<void>;
  setScene: (scene: Scene) => Promise<void>;
  step: (direction: 1 | -1) => Promise<void>;
  more?: ReactNode;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus(done);
    } catch {
      setStatus("Couldn't update the projector. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="projector-panel">
      <h2>Projector</h2>
      <div className="venue-monitor">
        <iframe title="Projector preview" allowFullScreen src={preview} />
      </div>
      <ScreenControls
        inbox={inbox}
        update={update}
        more={
          <>
            <label>
              On screen now
              <Select
                value={room.screen_scene ?? "stories"}
                disabled={busy}
                onChange={(e) => void run(() => setScene(e.target.value as Scene), "Projector updated.")}
              >
                <option value="stories">Photos</option>
                <option value="join">Guest QR code</option>
                <option value="intermission">Intermission</option>
              </Select>
            </label>
            <ProjectorSettings
              key={room.id}
              title={title}
              value={room.projector_style}
              save={saveStyle}
              stories={inbox.stories.filter((story) => story.status === "approved" && story.photo)}
            />
            {more}
          </>
        }
      >
        <div className="projector-everyday">
          <label>
            Slide duration
            <Select
              value={room.screen_interval ?? 12}
              disabled={busy}
              onChange={(e) => void run(() => setInterval(+e.target.value), "Slide duration saved.")}
            >
              {[5, 8, 12, 20, 30, 45, 60].map((seconds) => (
                <option value={seconds} key={seconds}>
                  {seconds} seconds
                </option>
              ))}
            </Select>
          </label>
          <div className="projector-step" role="group" aria-label="Move the slideshow">
            <button className="btn secondary small" disabled={busy} onClick={() => void run(() => step(-1), "Went back. The slideshow is paused.")}>
              Previous
            </button>
            <button className="btn secondary small" disabled={busy} onClick={() => void run(() => step(1), "Moved on. The slideshow is paused.")}>
              Next
            </button>
          </div>
          <p role="status" className="projector-status">
            {status}
          </p>
        </div>
      </ScreenControls>
    </aside>
  );
}
