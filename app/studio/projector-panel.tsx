"use client";

import { useRef, useState, type ReactNode } from "react";
import { ScreenControls } from "../guest/inbox";
import { screenFields, type GuestRoom, type Inbox, type ScreenChange } from "../guest/shared";
import type { ProjectorAppearance } from "../guest/presentation";
import { Select } from "../ui/select";
import { ProjectorSettings } from "./presentation-settings";
import { tourSignal } from "./tour/steps";

type Scene = NonNullable<GuestRoom["screen_scene"]>;

// Reception's projector: on the left, what the room sees and the button that opens it; on the right, the
// controls, which stay in the studio and never appear on the projector. Both studios use it; they differ
// only in how each change is saved.
export function ProjectorPanel({
  inbox,
  preview,
  screen,
  reader,
  title,
  room,
  update,
  saveStyle,
  setInterval,
  setScene,
  step,
  copyLink,
  more,
  hint,
}: {
  inbox: Inbox;
  preview: string;
  // The projector page itself, to open on the venue's screen.
  screen: string;
  reader: string;
  title: string;
  room: Pick<GuestRoom, "id" | "screen_interval" | "screen_scene" | "projector_style">;
  update: (change: ScreenChange) => Promise<void>;
  saveStyle: (settings: ProjectorAppearance) => Promise<void>;
  setInterval: (seconds: number) => Promise<void>;
  setScene: (scene: Scene) => Promise<void>;
  step: (direction: 1 | -1) => Promise<void>;
  copyLink?: ReactNode;
  more?: ReactNode;
  // A line under the introduction, such as how to try the projector in a rehearsal.
  hint?: ReactNode;
}) {
  const [status, setStatus] = useState("");
  const [stepping, setStepping] = useState(false);
  // The latest pause or resume shows at once, before the save returns.
  const [pausing, setPausing] = useState<boolean>();
  const paused = pausing ?? !!inbox.screen.rotation_paused;
  const frame = useRef<HTMLIFrameElement>(null);
  // The preview shows a change at once, then reloads when the change has saved.
  const nudge = (patch?: object) =>
    frame.current?.contentWindow?.postMessage({ type: "afterglow:screen", patch }, location.origin);
  async function run(action: () => Promise<void>, done: string, patch?: object) {
    setStatus("");
    if (patch) nudge(patch);
    try {
      await action();
      setStatus(done);
    } catch {
      setStatus("Couldn't update the projector. Try again.");
    }
    nudge();
  }
  const opened = () => tourSignal("screen-opened");
  return (
    <section className="projector-band" aria-labelledby="projector-title" data-tour="projector">
      <div className="projector-stage">
        <h2 id="projector-title">Projector</h2>
        <p>
          Open the projector on the laptop connected to the venue&rsquo;s screen or TV, then make it full screen. It shows
          only your guests&rsquo; photos & notes. The controls stay here, so you or a helper can change it from any device.
        </p>
        {hint && <p className="projector-hint">{hint}</p>}
        <div className="venue-monitor">
          <iframe ref={frame} title="Projector preview" tabIndex={-1} src={preview} />
          <a className="monitor-open" href={screen} target="_blank" rel="noreferrer" onClick={opened} tabIndex={-1} aria-hidden="true">
            <span>Open projector</span>
          </a>
        </div>
        <div className="projector-open" data-tour="projector-open">
          <a className="btn" href={screen} target="_blank" rel="noreferrer" onClick={opened}>
            Open projector
          </a>
          {copyLink}
          <a className="link" href={reader} target="_blank" rel="noreferrer">
            Read the newspaper
          </a>
        </div>
      </div>
      <aside className="projector-controls" aria-label="Projector controls">
        <h3 className="projector-controls-title">Controls</h3>
        {/* The slideshow controls apply to every layout, so they sit above the layouts. */}
        <section className="projector-slideshow" aria-labelledby="projector-slideshow-title">
          <h4 id="projector-slideshow-title">Slideshow</h4>
          <div className="projector-everyday">
            <label>
              Slide duration
              <Select
                value={room.screen_interval ?? 12}
                onChange={(e) => void run(() => setInterval(+e.target.value), "Slide duration saved.", { screen_interval: +e.target.value })}
              >
                {[5, 8, 12, 20, 30, 45, 60].map((seconds) => (
                  <option value={seconds} key={seconds}>
                    {seconds} seconds
                  </option>
                ))}
              </Select>
            </label>
            <div className="projector-step" role="group" aria-label="Move the slideshow">
              <button
                className="btn secondary"
                onClick={async () => {
                  setPausing(!paused);
                  await run(
                    () => update({ p_paused: !paused }),
                    paused ? "The slideshow is playing." : "The slideshow is paused.",
                    { rotation_paused: !paused },
                  );
                  setPausing(undefined);
                }}
              >
                {paused ? "Resume slideshow" : "Pause slideshow"}
              </button>
              {([-1, 1] as const).map((direction) => (
                <button
                  key={direction}
                  className="btn secondary"
                  disabled={stepping}
                  onClick={async () => {
                    setStepping(true);
                    await run(() => step(direction), direction < 0 ? "Went back. The slideshow is paused." : "Moved on. The slideshow is paused.");
                    setStepping(false);
                  }}
                >
                  {direction < 0 ? "Previous" : "Next"}
                </button>
              ))}
            </div>
            <p role="status" className="projector-status">
              {status}
            </p>
          </div>
        </section>
        <ScreenControls
          inbox={inbox}
          links={false}
          slideshow={false}
          update={async (change) => {
            nudge(screenFields(change));
            try {
              await update(change);
            } finally {
              nudge();
            }
          }}
          more={
            <>
              <label>
                On screen now
                <Select
                  value={room.screen_scene ?? "stories"}
                  onChange={(e) => void run(() => setScene(e.target.value as Scene), "Projector updated.", { screen_scene: e.target.value })}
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
                save={async (settings) => {
                  await saveStyle(settings);
                  nudge();
                }}
                stories={inbox.stories.filter((story) => story.status === "approved" && story.photo)}
              />
              {more}
            </>
          }
        />
      </aside>
    </section>
  );
}
