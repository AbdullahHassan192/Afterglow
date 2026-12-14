"use client";

import { useCallback, useMemo, useState } from "react";
import { track, useAnalyticsView } from "../analytics/browser";
import { trackModeration } from "../analytics/moderation";
import { withGuestSource, type AnalyticsContext } from "../analytics/events";
import {DownloadPhotos} from "./download-photos";
import {GuestSettings} from "./presentation-settings";
import {WeddingTools} from "./wedding-tools";
import {voteResults} from "../vote-results";
import {Album} from "./album";
import {HostGame} from "./game";
import { NewspaperEditor } from "./newspaper";
import { ProjectorPanel } from "./projector-panel";
import { sectionOf, type StudioView } from "./sections";
import { CopyLink } from "./studio-chrome";
import { InviteCard } from "../guest/invite";
import { StoryInbox } from "../guest/inbox";
import { cacheInboxPhotos, useInbox } from "../guest/use-inbox";
import {
  guestPhotoBucket,
  guestStoryColumns,
  moderationParams,
  samplePhotoUrl,
  samplesVisible,
  visibleStories,
  type GuestRoom,
  type GuestStory,
  type Inbox,
  type Moderation,
  type ScreenChange,
} from "../guest/shared";
import { db, retireData } from "./supabase";

type Action = "create" | "pause" | "resume" | "replace" | "rotate" | "helper" | "revoke";

export default function RehearsalInvite({
  weddingId, publication,date,weddingDate,opening,cover,crop,
  names,
  partners,
  view,
  navigate,
  dirty,
  welcome,
}: {
  weddingId: string; publication:string; date:string;weddingDate:string;opening:string;cover:boolean;crop:number;
  names: string;
  partners: readonly [string, string];
  view: StudioView;
  navigate: (view: StudioView) => void;
  dirty: boolean;
  // Before → Guest page edits the welcome, which is saved with the wedding details.
  welcome: { value: string; save: (note: string) => Promise<void> };
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signedPhotos = useMemo(cacheInboxPhotos, [weddingId]);

  const load = useCallback(async (): Promise<{ room: GuestRoom; inbox: Inbox } | null> => {
    const { data: room, error } = await db!
      .from("guest_rooms")
      .select("*")
      .eq("wedding_id", weddingId)
      .maybeSingle<GuestRoom>();
    if (error) throw error;
    if (!room) return null;
    const rows = await db!
      .from("guest_stories")
      .select(guestStoryColumns)
      .eq("room_id", room.id)
      .order("created_at", { ascending: false })
      .returns<GuestStory[]>();
    if (rows.error) throw rows.error;
    // Sample content the couple has hidden stays out of the studio.
    const stories = visibleStories(rows.data, samplesVisible(room, weddingDate));
    const photos = db!.storage.from(guestPhotoBucket);
    const urls = await signedPhotos(
      stories.flatMap((story) => story.photo_path && !story.sample ? [story.photo_path] : []),
      async (paths) => (await photos.createSignedUrls(paths, 300)).data,
    );
    return {
      room,
      inbox: {
        readerToken: room.reader_token, noteCapacity: room.note_capacity,
        screen: { projector_style:room.projector_style,screen_count:room.screen_count,auto_approve:room.auto_approve,screen_layout: room.screen_layout, rotation_paused: room.rotation_paused },
        stories: stories.map(({ photo_path, ...story }) => ({ ...story, isMessage: photo_path === null,
          photo: photo_path ? samplePhotoUrl(photo_path) ?? urls.get(photo_path) : undefined })),
      },
    };
  }, [weddingId, weddingDate, signedPhotos]);

  const { data, error: loadError, refresh } = useInbox(load);
  const room = data?.room;
  const list = data?.inbox.stories ?? [];
  const published = list.filter((s) => s.status === "approved" && !s.isMessage);
  const approvedMessages = list.filter((s) => s.status === "approved" && s.isMessage).length;
  const pending = list.filter((s) => s.status === "pending").length;
  const capacity = room?.capacity ?? 5;
  const live = capacity === 200;
  const showingSamples = !!room && samplesVisible(room, weddingDate);
  const analytics = { actor_role: "host", mode: live ? "live" : "rehearsal", surface: "invite", wedding_id: weddingId, room_id: room?.id } satisfies AnalyticsContext;
  useAnalyticsView("host_onboarding_step_viewed", { ...analytics, step: "rehearsal", onboarding_version: "host_rehearsal_v1" }, data === null && view === "card" && weddingId);
  useAnalyticsView("inbox_viewed", { ...analytics, surface: "inbox", pending_count: pending }, view === "reception" && (room?.id ?? false));
  useAnalyticsView("print_section_viewed", { ...analytics, surface: "print", edition_type: live ? "full" : "proof", approved_count: published.length }, view === "newspaper" && data !== undefined && weddingId);

  async function update(action: Action) {
    if (
      action === "rotate" &&
      !confirm(
        "Replace every link? Previous guest cards, review links, reader and display links will stop working.",
      )
    )
      return;
    if (action === "revoke" && !confirm("Stop sharing the review inbox with your helper?")) return;
    if (
      action === "replace" &&
      !confirm("Replace this guest link? The previous link and QR code will stop working.")
    )
      return;
    setBusy(true);
    setError("");
    try {
      const { data: updated, error } = await db!.rpc("manage_rehearsal", { p_wedding: weddingId, p_action: action });
      if (error || !updated) throw error ?? new Error();
      if (action === "create" && !room) track("rehearsal_created", { ...analytics, room_id: updated.id,
        capacity_limit: updated.capacity ?? 5 }, { once: updated.id });
      await refresh();
      if (action === "create") navigate("card");
    } catch {
      setError("Couldn't update the guest link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function moderate(edit: Moderation) {
    const { data, error } = await db!.rpc("moderate_guest_story", moderationParams(room!.id, edit));
    if (error || !data) track("story_moderation_failed", { ...analytics, surface: "inbox", story_key: edit.id, error_code: error ? "unavailable" : "conflict" });
    if (error) throw new Error("Couldn't update this story. Try again.");
    if (data) trackModeration({ ...analytics, surface: "inbox" }, edit, list.find(story => story.id === edit.id));
    await refresh();
    if (!data) throw new Error("This story changed in another tab. Reopen it to see the latest version.");
  }

  async function savePresentation(kind:"guest"|"projector",settings:object) {
    if(!room) return;
    const {error}=await db!.rpc("save_presentation",{p_room:room.id,p_kind:kind,p_settings:settings});
    if(error)throw error;
    await refresh();
  }

  async function screenTools(settings: Record<string, string | number>) {
    const { error } = await db!.rpc("set_wedding_tools", { p_room: room!.id, ...settings });
    if (error) throw error;
    await refresh();
  }

  async function updateScreen(change: ScreenChange) {
    const { error } = await db!.rpc("p_auto" in change||"p_count" in change?"configure_reception":"set_guest_screen", { p_room: room!.id, ...change });
    if (error) throw error;
    if ("p_layout" in change && change.p_layout !== room?.screen_layout) track("screen_layout_changed", { ...analytics, surface: "screen", layout: change.p_layout });
    await refresh();
  }

  async function retire(action: "story" | "reset", story?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await retireData(weddingId, action, story);
      await refresh();
      setMessage(
        result.pending
          ? "Access removed. Photo cleanup is pending."
          : action === "story"
            ? "Story deleted."
            : "Your new rehearsal is ready.",
      );
    } catch (e) {
      setError("Couldn't complete that change. Refresh and try again.");
      if (action === "story") throw e;
    } finally {
      setBusy(false);
    }
  }
  // Sample content never uses up the limits.
  const real = list.filter(story => !story.sample);
  const photoCount = real.filter(story => !story.isMessage).length;
  const noteCount = real.length - photoCount;
  const photosLeft = Math.max(0, capacity - photoCount);
  const notesLeft = Math.max(0, (room?.note_capacity ?? 0) - noteCount);
  const full = room?.note_capacity ? photosLeft + notesLeft === 0 : real.length >= capacity;
  const reader = "/paper/" + room?.reader_token;
  const screen = "/screen/" + room?.reader_token;
  const activeSlug=room?.guest_slug && room.slug_join_token===room.join_token?room.guest_slug:undefined;
  const join = activeSlug?"/w/"+activeSlug:"/join/" + room?.join_token;
  const collection = room && (
    <div className="collection">
      <p>{!room.open ? "Submissions are paused." : full ? "Submissions full." : "Submissions are open."}</p>
      <span>
        {room.note_capacity ? photosLeft + " photos and " + notesLeft + " notes left"
          : Math.max(0, capacity - real.length) + " submissions left"}
      </span>
      <button className="link" disabled={busy} onClick={() => update(room.open ? "pause" : "resume")}>
        {room.open ? "Pause submissions" : "Resume submissions"}
      </button>
    </div>
  );

  const section = sectionOf(view).id;
  const lead = (s: (typeof published)[number]) => (
    <div key={s.id} className="print-row">
      {s.photo && <img src={s.photo} alt="" />}
      <strong>{s.headline}</strong>
      <button
        className="link"
        onClick={async () => {
          try {
            await moderate({ ...s, action: s.featured ? "unpin" : "pin" });
          } catch {
            setError("Refresh the inbox before changing the lead.");
          }
        }}
      >
        {s.featured ? "Unpin lead" : "Pin as lead"}
      </button>
    </div>
  );

  return (
    <section className="reception" aria-label="Wedding studio">
      {dirty && (
        <p className="sync">Guests see the saved version. Save your changes in Before → Details to update it.</p>
      )}
      {loadError && (
        <p role="alert">
          {loadError}{" "}
          <button className="link" onClick={refresh}>
            Refresh
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {data === undefined && !loadError && view !== "details" && <p role="status">Checking your wedding…</p>}
      {live && room && section === "before" && (
        <SampleContentSwitch room={room} weddingDate={weddingDate} hasGuests={real.length > 0} refresh={refresh} />
      )}
      {data === null && view !== "details" && (
        <div className="start-rehearsal">
          <h2>Try a story with a friend</h2>
          <p>
            Send a rehearsal link to yourself or a friend. Submit a story with a photo from a phone, then approve it
            under During → Review &amp; projector. A rehearsal includes five photos and three notes.
          </p>
          <button className="btn red" disabled={busy} onClick={() => update("create")}>
            Create rehearsal link
          </button>
        </div>
      )}
      {room && data && view === "card" && (
        <div className="reception-grid">
          <div>
            <h2>Table card</h2>
            <p>
              Print a card for each table. Guests scan the QR code to send photos and notes.{" "}
              {!live && "This code is for rehearsal only."}
            </p>
            <InviteCard
              key={room.join_token}
              token={room.join_token}
              alias={activeSlug}
              weddingId={weddingId}
              mode={live ? "Wedding Edition" : "Rehearsal"}
              names={names}
              newspaper={publication}
              analytics={analytics}
            />
            {collection}
            <details className="manage-links">
              <summary>Replace links{!live && " or reset rehearsal"}</summary>
              <p>
                Replacing the guest link keeps your photos and notes. Existing newspaper and projector links will show
                the new table card.
              </p>
              <button className="link" disabled={busy} onClick={() => update("replace")}>
                Replace guest link
              </button>
              <button className="link" disabled={busy} onClick={() => update("rotate")}>
                Replace all links
              </button>
              {!live && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete all rehearsal photos and notes and replace every link? Your wedding details stay saved.",
                      )
                    )
                      void retire("reset");
                  }}
                >
                  Reset rehearsal
                </button>
              )}
            </details>
          </div>
          <aside>
            <h3>Share with family</h3>
            {room.open && !full ? (
              <>
                <p>Send an invitation or ask for one more memory the morning after.</p>
                <CopyLink
                  path={withGuestSource(join, "copied_link")}
                  prefix={
                    live
                      ? "Share a photo or leave a message for " + names + ". "
                      : "Help us rehearse for " + names + " by sharing a photo or a message. "
                  }
                  label="Copy invitation"
                  analytics={analytics}
                  action="copy_invite"
                />
                <CopyLink
                  path={withGuestSource(join, "reminder")}
                  prefix="One more photo from yesterday? Add it to our wedding newspaper here. "
                  label="Copy reminder"
                  analytics={analytics}
                  action="copy_reminder"
                />
              </>
            ) : (
              <p>Guests can still read the newspaper. They cannot send new photos or notes.</p>
            )}
            <WeddingTools key={room.join_token} room={room} kind="invitation" refresh={refresh} />
          </aside>
        </div>
      )}
      {room && view === "guest" && (
        <GuestSettings
          key={room.id}
          value={room.guest_style}
          title={publication}
          names={names}
          date={date}
          guestUrl={join}
          cover={cover ? "/api" + reader + "/photo/opening" : undefined}
          welcome={welcome}
          save={(settings) => savePresentation("guest", settings)}
        />
      )}
      {room && view === "game" && (
        <div className="reception-grid">
          <div data-tour="game">
            <HostGame key={room.id} room={room} partners={partners} refresh={refresh} />
          </div>
          <aside>
            <h3>How the game works</h3>
            <p>
              Guests vote on the guest page. You see the votes here, and the results go on the last page of your
              newspaper.
            </p>
          </aside>
        </div>
      )}
      {room && data && view === "reception" && (
        <div className="reception-grid during">
          <div>
            <StoryInbox
              capacity={capacity}
              noteCapacity={room.note_capacity}
              key={room.id}
              stories={list}
              moderate={moderate}
              refresh={refresh}
              erase={(id) => retire("story", id)}
            />
            {collection}
            <details className="manage-links">
              <summary>Ask a friend to review</summary>
              <p>
                Your moderator can see every submission, edit stories and control the projector. They can also turn
                automatic approval on or off.
              </p>
              {room.helper_token ? (
                <>
                  <CopyLink path={"/review#" + room.helper_token} label="Copy private review link" analytics={analytics} action="copy_moderator" />
                  <button className="link" disabled={busy} onClick={() => update("revoke")}>
                    Revoke access
                  </button>
                </>
              ) : (
                <button className="link" disabled={busy} onClick={() => update("helper")}>
                  Create private review link
                </button>
              )}
            </details>
          </div>
          <ProjectorPanel
            inbox={data.inbox}
            preview={live && showingSamples ? screen + "?samples" : screen}
            title={publication}
            room={room}
            update={updateScreen}
            saveStyle={(settings) => savePresentation("projector", settings)}
            setInterval={(seconds) => screenTools({ p_interval: seconds })}
            setScene={(scene) => screenTools({ p_scene: scene })}
            step={(step) => screenTools({ p_step: step, p_scene: "stories" })}
            more={
              <>
                <CopyLink path={screen} label="Copy projector link" analytics={analytics} action="copy_screen" />
                <p>
                  Use Guest QR code to show a large invitation. When submissions stop, the code opens the newspaper.
                </p>
              </>
            }
          />
        </div>
      )}
      {room && data && view === "newspaper" && (
        <>
          <div className="view-intro">
            <h2>Your newspaper</h2>
            <p>
              We&rsquo;ve laid out your pages from the approved photos, notes and game results. Change anything, then
              print or save a PDF. {!live && "A rehearsal newspaper carries a watermark."}
            </p>
            {pending > 0 && (
              <button className="link" onClick={() => navigate("reception")}>
                Review {pending} pending {pending === 1 ? "photo or note" : "photos and notes"}
              </button>
            )}
            <p className="sync">
              {published.length} {published.length === 1 ? "photo" : "photos"} and {approvedMessages}{" "}
              {approvedMessages === 1 ? "note" : "notes"} approved.
            </p>
          </div>
          <NewspaperEditor
            pub={{ title: publication, date, room: room.id, proof: !live }}
            cover={{ id: "opening", headline: names, caption: opening, byline: "", crop,
              photo: cover ? "/api" + reader + "/photo/opening" : undefined }}
            votes={voteResults(room, partners, !live && showingSamples)}
            partners={partners}
            entries={list.filter((s) => s.status === "approved").sort((a, b) => Number(!!b.featured) - Number(!!a.featured))}
          />
          {published.length > 0 && (
            <details className="manage-links">
              <summary>Pick the lead photo</summary>
              {published.map(lead)}
              <p className="sync">The lead photo comes first in the online newspaper and starts the projector loop.</p>
            </details>
          )}
        </>
      )}
      {room && view === "album" && (
        <div className="view-wide">
          <h2>Album</h2>
          <p>Every photo and note from your guests, including the ones you declined.</p>
          <Album room={room} stories={list} partners={partners} />
          <DownloadPhotos weddingId={weddingId} />
          <p className="sync">
            Includes stored photos from this wedding, including private submissions. Where available, the archive uses
            the uncropped photo.
          </p>
        </div>
      )}
      {room && view === "share" && (
        <div className="reception-grid">
          <div>
            <h2>Share your newspaper</h2>
            <p>Anyone with the link can read your opening story and the approved photos online.</p>
            <CopyLink path={reader} label="Copy newspaper link" analytics={analytics} action="copy_reader" />
            <p>
              <a className="link" href={reader} target="_blank" rel="noreferrer">
                Read online
              </a>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

// Sample content helps a couple check their settings before guests arrive. It turns itself off for good
// when the first guest sends something, and it never shows after the wedding day starts.
function SampleContentSwitch({ room, weddingDate, hasGuests, refresh }: {
  room: GuestRoom; weddingDate: string; hasGuests: boolean; refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dayOf = weddingDate <= new Date().toISOString().slice(0, 10);
  const locked = hasGuests || dayOf;
  const on = samplesVisible(room, weddingDate);
  async function change(show: boolean) {
    setBusy(true);
    setError("");
    try {
      const { data, error } = await db!.rpc("set_sample_content", { p_room: room.id, p_show: show });
      if (error) throw error;
      if (!data) setError("Sample content is off now that your wedding has started.");
      await refresh();
    } catch {
      setError("Couldn't change this setting. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sample-switch">
      <label className="settings-check">
        <input type="checkbox" checked={on} disabled={busy || (locked && !on)} onChange={(e) => void change(e.target.checked)} />
        <span>
          <strong>Show sample content</strong>
          <small>Preview your settings with example photos, notes and votes before guests arrive. Guests never see them.</small>
        </span>
      </label>
      {locked && !on && (
        <p className="sync">
          {hasGuests ? "Sample content is off now that guests are sending photos and notes."
            : "Sample content is off from your wedding day."}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
