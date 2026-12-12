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
    if (!room) return;
    void refresh(room);
    const timer = setInterval(() => { if (!document.hidden) void refresh(room); }, 6000);
    return () => clearInterval(timer);
  }, [room, refresh]);

  async function start() {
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
    {!room ? <>
      <p>Send a sample story and see it arrive in this wedding's pending list.</p>
      <button type="button" className="btn red demo-start" disabled={busy} onClick={() => void start()}>
        {busy ? "Creating your demo link…" : "Start guest demo"}
      </button>
    </> : <>
      <p>Open the guest page here or scan the code with your phone. This demo link lasts 24 hours.</p>
      <InviteCard key={room.joinToken} token={room.joinToken} mode="Demo" />
      <StoryList stories={stories} busy={busy} refresh={() => void refresh(room)} />
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
