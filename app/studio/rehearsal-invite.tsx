"use client";

import { useCallback, useEffect, useState } from "react";
import { InviteCard, StoryList, type StorySummary } from "../guest/invite";
import { guestPhotoBucket, guestStoryColumns, type GuestRoom, type GuestStory } from "../guest/shared";
import { db } from "./supabase";

type Action = "create" | "pause" | "resume" | "replace";

export default function RehearsalInvite({ weddingId }: { weddingId: string }) {
  const [room, setRoom] = useState<GuestRoom | null>();
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const { data, error } = await db!.from("guest_rooms").select("*").eq("wedding_id", weddingId).maybeSingle<GuestRoom>();
      if (error) throw error;
      setRoom(data);
      if (!data) return;
      const rows = await db!.from("guest_stories").select(guestStoryColumns).eq("room_id", data.id)
        .order("created_at", { ascending: false }).returns<GuestStory[]>();
      if (rows.error) throw rows.error;
      const photos = db!.storage.from(guestPhotoBucket);
      const paths = rows.data.map(story => story.photo_path);
      const signed = paths.length ? (await photos.createSignedUrls(paths, 300)).data : [];
      const urls = new Map(signed?.map(photo => [photo.path, photo.signedUrl]));
      setStories(rows.data.map(({ photo_path, ...story }) => ({ ...story, photo: urls.get(photo_path) ?? undefined })));
    } catch {
      setError("Couldn't load the guest link or stories. Try again.");
    } finally {
      setBusy(false);
    }
  }, [weddingId]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function update(action: Action) {
    if (action === "replace" && !confirm("Replace this guest link? The previous link and QR code will stop working.")) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await db!.rpc("manage_rehearsal", { p_wedding: weddingId, p_action: action });
      if (error || !data) throw error ?? new Error();
      setRoom(data);
    } catch {
      setError("Couldn't update the guest link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="guest-invite host-invite" id="guest-submissions" aria-label="Guest submissions">
    <div>
      <h2>Guest submissions</h2>
      <p>Share a rehearsal link so guests can send photos and headlines. This inbox holds up to five private test stories.</p>
      {room === null && <button type="button" className="btn red" disabled={busy} onClick={() => void update("create")}>
        Create rehearsal link
      </button>}
      {room === undefined && (error
        ? <button type="button" className="link" onClick={() => void refresh()}>Try again</button>
        : <p role="status">Loading guest link…</p>)}
      {room && <>
        <InviteCard key={room.join_token} token={room.join_token} mode="Rehearsal" />
        <p>{room.open ? "Submissions are open." : "Submissions are paused."}</p>
        <div className="invite-actions">
          <button type="button" className="link" disabled={busy} onClick={() => void update(room.open ? "pause" : "resume")}>
            {room.open ? "Pause submissions" : "Resume submissions"}
          </button>
          <button type="button" className="link" disabled={busy} onClick={() => void update("replace")}>Replace guest link</button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
    {room && <StoryList stories={stories} busy={busy} refresh={() => void refresh()} />}
  </section>;
}
