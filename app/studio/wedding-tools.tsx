"use client";

import { useState } from "react";
import { db } from "./supabase";
import type { GuestRoom } from "../guest/shared";
import { Select } from "../ui/select";

export function WeddingTools({
  room,
  kind,
  refresh,
}: {
  room: GuestRoom;
  kind: "venue" | "invitation";
  refresh: () => Promise<void>;
}) {
  const [slug, setSlug] = useState(room.slug_join_token === room.join_token ? (room.guest_slug ?? "") : "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  async function save(settings: Record<string, string | number>, message: string) {
    setSaving(true);
    setStatus("");
    try {
      const { error } = await db!.rpc("set_wedding_tools", { p_room: room.id, ...settings });
      if (error) {
        setStatus(error.code === "23505" ? "That link is already in use." : "Couldn’t save this change.");
        return;
      }
      await refresh();
      setStatus(message);
    } catch {
      setStatus("Couldn’t save this change.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="wedding-tools">
      {kind === "venue" ? (
        <>
          <h3>Control the display</h3>
          <fieldset disabled={saving}>
            <label>
              Time between stories{" "}
              <Select
                value={room.screen_interval ?? 12}
                onChange={(e) => void save({ p_interval: +e.target.value }, "Display timing saved.")}
              >
                {[5, 8, 12, 20, 30, 45, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} seconds
                  </option>
                ))}
              </Select>
            </label>
            <label>
              On screen now{" "}
              <Select
                value={room.screen_scene ?? "stories"}
                onChange={(e) => void save({ p_scene: e.target.value }, "Display updated.")}
              >
                <option value="stories">Show stories</option>
                <option value="join">Show guest QR</option>
                <option value="intermission">Intermission</option>
              </Select>
            </label>
            <div className="wedding-tool-buttons">
              <button
                className="btn secondary small"
                onClick={() => save({ p_step: -1, p_scene: "stories" }, "Stepped back. Rotation paused.")}
              >
                Previous
              </button>
              <button
                className="btn secondary small"
                onClick={() => save({ p_step: 1, p_scene: "stories" }, "Stepped forward. Rotation paused.")}
              >
                Next
              </button>
            </div>
          </fieldset>
        </>
      ) : (
        <>
          <h3>Guest link and language</h3>
          <label>
            Guest and newspaper controls{" "}
            <Select
              disabled={saving}
              value={room.guest_language ?? "en"}
              onChange={(e) => void save({ p_language: e.target.value }, "Guest language saved.")}
            >
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="it">Italiano</option>
              <option value="ur">اردو</option>
            </Select>
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save({ p_slug: slug }, "Guest link saved.");
            }}
          >
            <label>
              Custom guest link{" "}
              <input
                autoCapitalize="none"
                maxLength={40}
                pattern={"[a-z0-9][a-z0-9\\-]{2,39}"}
                value={slug}
                placeholder="maya-and-jo"
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
              />
            </label>
            <p>
              Use 3–40 lowercase letters, numbers or hyphens. Leave blank to remove the custom link. Replacing the
              guest link also resets its custom address.
            </p>
            <button className="btn secondary small" disabled={saving}>
              Save custom link
            </button>
          </form>
        </>
      )}
      <small role="status">{status}</small>
    </section>
  );
}
