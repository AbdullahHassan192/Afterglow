"use client";

import { useCallback, useMemo, useState } from "react";
import { InviteCard } from "../guest/invite";
import { ScreenControls, StoryInbox } from "../guest/inbox";
import { cacheInboxPhotos, useInbox } from "../guest/use-inbox";
import { guestPhotoBucket, guestStoryColumns, moderationParams,
  type GuestRoom, type GuestStory, type Inbox, type Moderation, type ScreenChange } from "../guest/shared";
import { db } from "./supabase";

type Action = "create" | "pause" | "resume" | "replace";

export default function RehearsalInvite({ weddingId }: { weddingId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signedPhotos = useMemo(cacheInboxPhotos, [weddingId]);

  const load = useCallback(async (): Promise<{ room: GuestRoom; inbox: Inbox } | null> => {
    const { data: room, error } = await db!.from("guest_rooms").select("*").eq("wedding_id", weddingId).maybeSingle<GuestRoom>();
    if (error) throw error;
    if (!room) return null;
    const rows = await db!.from("guest_stories").select(guestStoryColumns).eq("room_id", room.id)
      .order("created_at", { ascending: false }).returns<GuestStory[]>();
    if (rows.error) throw rows.error;
    const photos = db!.storage.from(guestPhotoBucket);
    const urls = await signedPhotos(rows.data.map(story => story.photo_path), async paths => (await photos.createSignedUrls(paths, 300)).data);
    return { room, inbox: {
      readerToken: room.reader_token,
      screen: { screen_layout: room.screen_layout, rotation_paused: room.rotation_paused },
      stories: rows.data.map(({ photo_path, ...story }) => ({ ...story, photo: urls.get(photo_path) })),
    } };
  }, [weddingId, signedPhotos]);

  const { data, error: loadError, refresh } = useInbox(load);
  const room = data?.room;

  async function update(action: Action) {
    if (action === "replace" && !confirm("Replace this guest link? The previous link and QR code will stop working.")) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await db!.rpc("manage_rehearsal", { p_wedding: weddingId, p_action: action });
      if (error || !data) throw error ?? new Error();
      await refresh();
    } catch {
      setError("Couldn't update the guest link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function moderate(edit: Moderation) {
    const { data, error } = await db!.rpc("moderate_guest_story", moderationParams(room!.id, edit));
    if (error) throw new Error("Couldn't update this story. Try again.");
    await refresh();
    if (!data) throw new Error("This story changed in another tab. Reopen it to see the latest version.");
  }

  async function updateScreen(change: ScreenChange) {
    const { error } = await db!.rpc("set_guest_screen", { p_room: room!.id, ...change });
    if (error) throw error;
    await refresh();
  }

  return <section className="guest-invite host-invite" id="guest-submissions" aria-label="Guest submissions">
    <div>
      <h2>Guest submissions</h2>
      <p>Collect up to five test stories and publish them to the rehearsal paper and venue screen.</p>
      {data === null && <button type="button" className="btn red" disabled={busy} onClick={() => void update("create")}>
        Create rehearsal link
      </button>}
      {data === null && <p className="invite-count">Anyone with a paper link can see the saved opening story and approved submissions.</p>}
      {data === undefined && !loadError && <p role="status">Loading guest link…</p>}
      {room && data && <>
        <InviteCard key={room.join_token} token={room.join_token} mode="Rehearsal" />
        <p>{room.open ? "Submissions are open." : "Submissions are paused."}</p>
        <div className="invite-actions">
          <button type="button" className="link" disabled={busy} onClick={() => void update(room.open ? "pause" : "resume")}>
            {room.open ? "Pause submissions" : "Resume submissions"}
          </button>
          <button type="button" className="link" disabled={busy} onClick={() => void update("replace")}>Replace guest link</button>
        </div>
        <ScreenControls inbox={data.inbox} update={updateScreen} />
      </>}
      {error && <p role="alert">{error}</p>}
      {loadError && <div><p role="alert">{loadError}</p><button type="button" className="link" onClick={() => void refresh()}>Try again</button></div>}
    </div>
    {data && <StoryInbox stories={data.inbox.stories} refresh={refresh} moderate={moderate} />}
  </section>;
}
