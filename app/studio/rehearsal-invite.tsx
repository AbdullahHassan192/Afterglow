"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { editionBenefits, editionPrice, weddingEdition } from "../checkout/offer";
import { track, useAnalyticsView } from "../analytics/browser";
import { trackModeration } from "../analytics/moderation";
import { withGuestSource, type AnalyticsContext, type EventProperties } from "../analytics/events";
import {DownloadPhotos} from "./download-photos";
import {GuestSettings, ProjectorSettings} from "./presentation-settings";
import {WeddingTools} from "./wedding-tools";
import {voteResults} from "../vote-results";
import {HostComposer} from "../playground";
import {Album} from "./album";
import {HostGame} from "./game";
import Keepsake from "../keepsake/preview";
import { InviteCard } from "../guest/invite";
import { ScreenControls, StoryInbox } from "../guest/inbox";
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
  tab,
  navigate,
  dirty,
}: {
  weddingId: string; publication:string; date:string;weddingDate:string;opening:string;cover:boolean;crop:number;
  names: string;
  partners: readonly [string, string];
  tab: string;
  navigate: (tab: string) => void;
  dirty: boolean;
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
  useAnalyticsView("host_onboarding_step_viewed", { ...analytics, step: "rehearsal", onboarding_version: "host_rehearsal_v1" }, data === null && tab === "invite" && weddingId);
  useAnalyticsView("inbox_viewed", { ...analytics, surface: "inbox", pending_count: pending }, tab === "inbox" && (room?.id ?? false));
  useAnalyticsView("print_section_viewed", { ...analytics, surface: "print", edition_type: live ? "full" : "proof", approved_count: published.length }, tab === "print" && data !== undefined && weddingId);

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
      if (action === "create") navigate("invite");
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

  return (
    <section className="reception" aria-label="Guest submissions">
      {dirty && (
        <p className="sync">Guests see the saved version. Save your changes in Wedding details to update it.</p>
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
      {data === undefined && !loadError && <p role="status">Checking your rehearsal…</p>}
      {data === null && tab !== "print" && (
        <div className="start-rehearsal">
          <h2>Try a story with a friend</h2>
          <p>
            Send a rehearsal link to yourself or a friend. Submit a story with a photo from a phone, then approve it
            under Review photos &amp; notes. A rehearsal includes five photos or notes.
          </p>
          <button className="btn red" disabled={busy} onClick={() => update("create")}>
            Create rehearsal link
          </button>
          <p className="sync">Wedding Edition gives you a separate guest link and QR code.</p>
        </div>
      )}
      {room && data && (
        <div className="reception-grid">
          {tab === "inbox" && (
            <>
              <StoryInbox
                capacity={capacity}
                noteCapacity={room.note_capacity}
                key={room.id}
                stories={list}
                moderate={moderate}
                refresh={refresh}
                erase={(id) => retire("story", id)}
              />
              <aside>
                {collection}
                <h3>Ask a friend to review</h3>
                <p>
                  Your moderator can see every submission, edit stories and control the projector. They can also turn automatic approval on or off.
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
              </aside>
            </>
          )}
          {tab === "invite" && (
            <>
              <div>
                <h2>{live ? "Invite your guests" : "Invite someone to rehearse"}</h2>
                <p>
                  Scan to check the guest experience before printing. {!live && "This code is for rehearsal only."}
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
                {!live && <button className="btn" type="button" onClick={() => navigate("screen")}>Check the venue screen</button>}
                {live && <SampleContentSwitch room={room} weddingDate={weddingDate} hasGuests={real.length > 0} refresh={refresh} />}
                {collection}
                <details className="manage-links">
                  <summary>Replace links{!live && " or reset rehearsal"}</summary>
                  <p>
                    Replacing the guest link keeps your stories. Existing reader and display links will show the
                    new invitation.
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
                            "Delete all rehearsal stories and photos and replace every link? Your wedding details stay saved.",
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
                      analytics={analytics} action="copy_invite"
                    />
                    <CopyLink
                      path={withGuestSource(join, "reminder")}
                      prefix="One more photo from yesterday? Add it to our wedding newspaper here. "
                      label="Copy reminder"
                      analytics={analytics} action="copy_reminder"
                    />
                  </>
                ) : (
                  <p>Guests can still read the newspaper. They cannot send new photos or notes.</p>
                )}
                <HostGame key={room.id} room={room} partners={partners} refresh={refresh}/>
                <WeddingTools key={room.join_token} room={room} kind="invitation" refresh={refresh}/>
                <h3>Read together</h3>
                <p>Anyone with this link can see the opening and approved stories.</p>
                <CopyLink path={reader} label="Copy newspaper link" analytics={analytics} action="copy_reader" />
                <a className="link" href={reader} target="_blank" rel="noreferrer">
                  Read the newspaper
                </a>
              </aside>
            </>
          )}
          {tab === "screen" && (
            <>
              <div>
                <h2>{live ? "Check the venue screen" : "Preview your rehearsal screen"}</h2>
                <p>
                  {live ? "Open the screen on the venue computer, then choose full screen. Layout changes here update it automatically."
                    : "Scan your rehearsal QR in the preview or open the venue screen at full size. Try approving a photo to see it appear."}
                </p>
                <div className="venue-monitor">
                  <iframe title={live ? "Live venue preview" : "Rehearsal venue preview"}
                    src={live && showingSamples ? screen + "?samples" : screen} />
                </div>
                {!live && <GoLiveOffer weddingId={weddingId} analytics={analytics} />}
              </div>
              <aside>
                <ScreenControls inbox={data.inbox} update={updateScreen} />
                <ProjectorSettings key={room.id} title={publication} value={room.projector_style} save={settings=>savePresentation("projector",settings)}/>
                <WeddingTools room={room} kind="venue" refresh={refresh}/>
                <CopyLink path={screen} label="Copy screen link" analytics={analytics} action="copy_screen" />
                <p>
                  Use the QR control on the display to show a large invitation. When submissions stop, the code
                  opens the newspaper.
                </p>
                {collection}
              </aside>
            </>
          )}
        </div>
      )}
      {tab === "guest"&&room&&<GuestSettings key={room.id} value={room.guest_style} title={publication} names={names}
        date={date} guestUrl={join} cover={cover?"/api"+reader+"/photo/opening":undefined}
        save={settings=>savePresentation("guest",settings)}/>}
      {tab === "print" && data !== undefined && (
        <div className="reception-grid">
          <div>
            <h2>Finish your newspaper</h2>
            <p>
              Choose Design each page to arrange the issue yourself. For a quick A4 proof, use the automatic layout.
            </p>
            {collection}
            {pending > 0 && (
              <button className="link" onClick={() => navigate("inbox")}>
                Review {pending} pending {pending === 1 ? "story" : "stories"}
              </button>
            )}
            <h3>
              {published.length} published {published.length === 1 ? "story" : "stories"}
            </h3>
            {published.length === 0 && <p>Your opening fills the cover until you approve a guest story.</p>}
            {room&&<Album room={room} stories={list} partners={partners}/>}
            <details className="manage-links"><summary>Pick the first story on the projector</summary>
            {published.map((s) => (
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
            ))}
            <p className="sync">
              A pinned story appears first in the online newspaper and starts the projector loop.
            </p></details>
          </div>
          <aside>
            <h3>{live ? "A4 wedding newspaper" : "A4 print proof"}</h3>
            <p>
              {!live && "This download has a rehearsal watermark. "} Editing later won’t change existing downloads.
            </p>
            <p>{approvedMessages} {approvedMessages === 1 ? "guest message" : "guest messages"} approved for print.</p>
            {room&&<>
            <HostComposer pub={{title:publication,date,room:room.id,proof:!live}}
              cover={{id:"opening",headline:names,caption:opening,byline:"",crop,photo:cover?"/api"+reader+"/photo/opening":undefined}}
              votes={voteResults(room,partners,!live && showingSamples)} partners={partners}
              entries={list.filter(s=>s.status==="approved").sort((a,b)=>Number(!!b.featured)-Number(!!a.featured))}/>
            <p className="sync">Arrange photos, notes and game results. Print your layout or save it as a PDF in your browser.</p>
            <h3>Automatic layout</h3><p>Use a template to make a separate PDF with your approved stories.</p>
            </>}
            <Keepsake weddingId={weddingId} live={live} partners={partners} stories={published.sort((a,b)=>Number(!!b.featured)-Number(!!a.featured)||Date.parse(b.published_at??b.created_at)-Date.parse(a.published_at??a.created_at))} />
            {room && <CopyLink path={reader} label="Copy newspaper link" analytics={analytics} action="copy_reader" />}
            <DownloadPhotos weddingId={weddingId}/>
            <p className="sync">Includes stored photos from this wedding, including private submissions. Where available, the archive uses the uncropped photo.</p>
          </aside>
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

function GoLiveOffer({ weddingId, analytics }: { weddingId: string; analytics: AnalyticsContext }) {
  const offer = { ...analytics, surface: "screen", placement: "screen", offer_code: weddingEdition.code,
    amount_minor: weddingEdition.amount, currency: weddingEdition.currency } as const;
  useAnalyticsView("edition_offer_viewed", offer, weddingId + ":screen");

  return (
    <section className="go-live-offer" aria-labelledby="go-live-title">
      <h3 id="go-live-title">Go live with the Wedding Edition</h3>
      <p><strong>{editionPrice} USD</strong> once per wedding.</p>
      <ul>{editionBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
      <Link className="btn live-primary" href={`/checkout?wedding=${weddingId}`}
        onClick={() => track("edition_upgrade_clicked", offer)}>Go live for {editionPrice}</Link>
    </section>
  );
}

function CopyLink({ path, label, prefix = "", analytics, action }: { path: string; label: string; prefix?: string;
  analytics: AnalyticsContext; action: EventProperties<"invite_action_completed">["action"] }) {
  const [status, setStatus] = useState("");
  return (
    <div className="copy-link" key={path}>
      <button
        className="link"
        onClick={async () => {
          const value = prefix + new URL(path, location.origin).href;
          try {
            await navigator.clipboard.writeText(value);
            track("invite_action_completed", { ...analytics, action });
            setStatus("Copied");
            setTimeout(() => setStatus(""), 3000);
          } catch {
            window.prompt("Select and copy", value);
          }
        }}
      >
        {label}
      </button>{" "}
      <small role="status">{status}</small>
    </div>
  );
}
