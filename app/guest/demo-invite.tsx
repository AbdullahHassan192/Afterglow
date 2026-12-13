"use client";

import { useCallback, useEffect, useState } from "react";
import { track, useAnalyticsView } from "../analytics/browser";
import { trackModeration } from "../analytics/moderation";
import Keepsake from "../keepsake/preview";
import { InviteCard } from "./invite";
import { ScreenControls, StoryInbox } from "./inbox";
import { sampleEdition, type Inbox, type Moderation, type SampleName } from "./shared";
import { useInbox } from "./use-inbox";

type DemoLink = { joinToken: string; editorToken: string; expiresAt: string; roomId?: string };
const demo = { actor_role: "visitor", mode: "qr_demo", surface: "invite" } as const;

export default function DemoInvite({ sample }: { sample: SampleName }) {
  const key = "guestpaper:demo:" + sample;
  const [room, setRoom] = useState<DemoLink>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(()=>{
    try {
      const cached=JSON.parse(sessionStorage.getItem(key) || "null") as DemoLink | null;
      if(cached && Date.parse(cached.expiresAt)>Date.now())setRoom(cached);
    } catch {}
  },[key]);

  const load = useCallback(async (activeRoom: DemoLink): Promise<Inbox> => {
    const res = await fetch("/api/demo", { headers: { Authorization: "Bearer " + activeRoom.editorToken } });
    if (res.status === 404) {
      setRoom(undefined);
      setError("This demo expired. Start a new guest demo.");
      try { sessionStorage.removeItem(key); } catch {}
    }
    if (!res.ok) throw new Error();
    return res.json();
  }, [key]);

  async function start() {
    setBusy(true);
    setError("");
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
      track("qr_demo_room_created", { ...demo, sample_id: sample, room_id: data.roomId });
      try { sessionStorage.setItem(key, JSON.stringify(data)); } catch {}
    } catch (error) {
      track("qr_demo_room_failed", { ...demo, sample_id: sample, error_code: "unavailable" });
      setError((error as Error).message || "Couldn't create a demo link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="guest-invite demo-invite">
    {!room ? <>
      <p>Send a sample story, approve it in the inbox, and see it on the venue screen.</p>
      <button type="button" className="btn red demo-start" disabled={busy} onClick={() => void start()}>
        {busy ? "Creating your demo link…" : "Create sample QR code"}
      </button>
    </> : <DemoDesk key={room.editorToken} room={room} load={load} sample={sample} />}
    {room && <button className="link justify-self-start" onClick={()=>{
      if(!confirm("Start a separate sample room? The old links will still work until they expire, but you’ll leave that inbox."))return;
      try { sessionStorage.removeItem(key); } catch {}
      setRoom(undefined);
    }}>Start a fresh sample</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

function DemoDesk({ room, load, sample }: { room: DemoLink; load: (room: DemoLink) => Promise<Inbox>; sample: SampleName }) {
  const loadRoom = useCallback(() => load(room), [load, room]);
  const { data, error, refresh } = useInbox(loadRoom);
  const [first, second] = sampleEdition(sample).couple.split(" & ");
  const analytics = { ...demo, room_id: room.roomId ?? data?.analytics?.room_id };
  useAnalyticsView("inbox_viewed", { ...analytics, surface: "inbox", pending_count: data?.stories.filter(story => story.status === "pending").length }, data ? (analytics.room_id ?? "demo-inbox") : false);

  async function update(input: object) {
    const res = await fetch("/api/demo", {
      method: "PATCH",
      headers: { Authorization: "Bearer " + room.editorToken, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const failure = await res.json().catch(() => null);
      if (res.status === 409 || res.status === 404) void refresh();
      throw new Error(failure?.error ?? "Couldn't update the demo. Try again.");
    }
    await refresh();
  }

  async function moderate(edit: Moderation) {
    try {
      await update(edit);
      trackModeration({ ...analytics, surface: "inbox" }, edit, data?.stories.find(story => story.id === edit.id));
    } catch (error) {
      track("story_moderation_failed", { ...analytics, surface: "inbox", story_key: edit.id, error_code: "unavailable" });
      throw error;
    }
  }

  return <div className="demo-desk">
    <div>
      <p>Scan with a phone or open the guest page in a new tab. This sample room expires after 24 hours.</p>
      <InviteCard token={room.joinToken} mode="Demo" analytics={analytics} />
      {data && <ScreenControls inbox={data} update={settings => update("p_layout" in settings
        ? { action: "layout", layout: settings.p_layout }
        : { action: "rotation", paused: settings.p_paused })} />}
      <div className="demo-keepsake">
        <Keepsake editorToken={room.editorToken} partners={[first, second]}
          stories={data?.stories.filter(story => story.status === "approved" && !story.isMessage)
            .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || Date.parse(b.published_at ?? b.created_at) - Date.parse(a.published_at ?? a.created_at))} />
      </div>
    </div>
    {data ? <StoryInbox stories={data.stories} refresh={refresh} moderate={moderate} />
      : !error && <p role="status">Loading the inbox…</p>}
    {error && <div><p role="alert">{error}</p><button type="button" className="link" onClick={() => void refresh()}>Try again</button></div>}
  </div>;
}
