"use client";

import { useCallback, useEffect, useState } from "react";
import { InviteCard, StoryList, type StorySummary } from "./invite";
import type { SampleName } from "./shared";

type DemoLink = { joinToken: string; editorToken: string; expiresAt: string };

export default function DemoInvite({ sample }: { sample: SampleName }) {
  const key = "guestpaper:demo:" + sample;
  const [room, setRoom] = useState<DemoLink>();
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async (activeRoom: DemoLink) => {
    try {
      const res = await fetch("/api/demo", { headers: { Authorization: "Bearer " + activeRoom.editorToken } });
      const data = await res.json();
      if (res.status === 404) {
        setRoom(undefined);
        try { sessionStorage.removeItem(key); } catch {}
      }
      if (!res.ok) throw new Error(data.error);
      setStories(data);
      setError("");
    } catch {
      setError("Couldn't refresh the demo stories. If the link expired, create a new one.");
    }
  }, [key]);

  useEffect(() => {
    if (!room || !visible) return;
    void refresh(room);
    const timer = setInterval(() => { if (!document.hidden) void refresh(room); }, 6000);
    return () => clearInterval(timer);
  }, [room, visible, refresh]);

  async function start() {
    setVisible(true);
    if (room) return;
    setBusy(true);
    setError("");
    setStories([]);
    try {
      let cached: DemoLink | undefined;
      try {
        const value = sessionStorage.getItem(key);
        if (value) cached = JSON.parse(value) as DemoLink;
      } catch {}
      if (cached && Date.parse(cached.expiresAt) > Date.now()) {
        setRoom(cached);
        return;
      }
      const res = await fetch("/api/demo?sample=" + sample, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRoom(data);
      try { sessionStorage.setItem(key, JSON.stringify(data)); } catch {}
    } catch (error) {
      setError((error as Error).message || "Couldn't create a demo link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="guest-invite demo-invite">
    {!visible || !room ? <>
      <button type="button" className="link" disabled={busy} onClick={() => void start()}>
        {busy ? "Creating your demo link…" : "Join from your phone"}
      </button>
      <p>Try a submission with a private link for this sample wedding.</p>
    </> : <>
      <h2>Join from your phone</h2>
      <p>Scan the code or open the guest page here. This demo link lasts 24 hours.</p>
      <InviteCard key={room.joinToken} token={room.joinToken} mode="Demo" />
      <StoryList stories={stories} busy={busy} refresh={() => void refresh(room)} />
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
