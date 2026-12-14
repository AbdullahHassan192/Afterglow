"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useAnalyticsView } from "../analytics/browser";
import { withGuestSource } from "../analytics/events";
import { InviteCard } from "../guest/invite";
import { StoryInbox } from "../guest/inbox";
import { samplesVisible } from "../guest/shared";
import { voteResults } from "../vote-results";
import { Album } from "./album";
import { DownloadPhotos } from "./download-photos";
import { HostGame } from "./game";
import { NewspaperEditor } from "./newspaper";
import { GuestSettings } from "./presentation-settings";
import { ProjectorPanel } from "./projector-panel";
import { sectionOf, type StudioView } from "./sections";
import { CopyLink, StudioHeader, StudioNav } from "./studio-chrome";
import { isLive, studioAnalytics, studioLinks, type Details, type StudioData, type StudioSource } from "./studio-data";
import { couple, dateLine, preparePhoto, suggestedTitle, title, type Wedding } from "./wedding";

// One studio for every wedding. A rehearsal and a live wedding share every view. Being live changes only
// the limits, the watermark, the Go live button and the sample content switch.
export function Studio({
  source,
  view,
  go,
  expiresAt,
  goLive,
  busy,
  linkTools,
  sampleSwitch,
  noRoom,
  erase,
  children,
}: {
  source: StudioSource & { data: StudioData };
  view: StudioView;
  go: (view: StudioView) => void;
  expiresAt?: string;
  goLive?: () => void;
  busy?: boolean;
  // Signed-in weddings can replace their links, share the review queue and pick a short guest link.
  linkTools?: { card: ReactNode; review: ReactNode; invitation: ReactNode };
  sampleSwitch?: ReactNode;
  // Shown instead of the guest views when a wedding has no guest room yet.
  noRoom?: ReactNode;
  // Signed-in weddings can delete a guest's photo or note for good.
  erase?: (id: string) => Promise<void>;
  children?: ReactNode;
}) {
  const { data, actions, error, refresh, editorToken } = source;
  const { wedding, room, inbox } = data;
  const live = isLive(data);
  const [notice, setNotice] = useState("");
  const names = couple(wedding);
  const partners = [wedding.partner_one, wedding.partner_two] as const;
  const newspaper = title(wedding);
  const links = room ? studioLinks(room) : undefined;
  const cover =
    wedding.cover_path && links
      ? "/api" + links.reader + "/photo/opening?v=" + wedding.cover_path.split("/").at(-1)
      : undefined;
  const stories = inbox?.stories ?? [];
  const showingSamples = !!room && samplesVisible(room, wedding.wedding_date);
  const approved = stories
    .filter((story) => story.status === "approved")
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  const approvedPhotos = approved.filter((story) => !story.isMessage);
  const pending = stories.filter((story) => story.status === "pending").length;
  // Sample content never uses up the limits.
  const real = stories.filter((story) => !story.sample);
  const capacity = room?.capacity ?? 5;
  const photosLeft = Math.max(0, capacity - real.filter((story) => !story.isMessage).length);
  const notesLeft = Math.max(0, (room?.note_capacity ?? inbox?.noteCapacity ?? 0) - real.filter((story) => story.isMessage).length);
  const full = room?.note_capacity ? photosLeft + notesLeft === 0 : real.length >= capacity;
  const noteCapacity = room?.note_capacity ?? inbox?.noteCapacity ?? 0;
  // The rehearsal's limits are shown once, in the header.
  const usage =
    !live && room
      ? [
          `${capacity - photosLeft} of ${capacity} photos`,
          noteCapacity ? `${noteCapacity - notesLeft} of ${noteCapacity} notes` : "",
        ]
          .filter(Boolean)
          .join(" · ") + " used"
      : undefined;
  const analytics = studioAnalytics(data);
  useAnalyticsView("studio_section_viewed", { ...analytics, section: view }, wedding.id + ":" + view);
  useAnalyticsView("inbox_viewed", { ...analytics, surface: "inbox", pending_count: pending }, view === "reception" && (room?.id ?? false));
  useAnalyticsView(
    "print_section_viewed",
    { ...analytics, surface: "print", edition_type: live ? "full" : "proof", approved_count: approvedPhotos.length },
    view === "newspaper" && wedding.id,
  );

  async function run(action: () => Promise<void>, done: string) {
    setNotice("");
    try {
      await action();
      setNotice(done);
    } catch (error) {
      setNotice(error instanceof Error && error.message ? error.message : "Could not save this change. Try again.");
    }
  }

  const collection = room && (
    <div className="collection">
      <p>
        {!room.open
          ? "Submissions are paused."
          : full
            ? "Submissions are full."
            : "Guests can send photos, leave a note and vote."}
      </p>
      <button className="link" onClick={() => void run(() => actions.submissions(!room.open), "Settings saved.")}>
        {room.open ? "Pause submissions" : "Resume submissions"}
      </button>
    </div>
  );

  return (
    <>
      <StudioHeader
        names={names}
        live={live}
        expiresAt={live ? undefined : expiresAt}
        date={dateLine(wedding.wedding_date)}
        goLive={goLive}
        busy={busy}
        usage={usage}
      />
      <StudioNav view={view} go={go} />
      <section className="reception" aria-label="Wedding studio">
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="link" onClick={refresh}>
              Refresh
            </button>
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {sectionOf(view).id === "before" && sampleSwitch}

        {view === "details" && (
          <div className="reception-grid">
            <DetailsForm key={wedding.id} wedding={wedding} save={actions.details} />
            <aside>
              <CoverPhoto key={wedding.cover_path ?? "none"} photo={cover} save={actions.cover} />
            </aside>
          </div>
        )}

        {view !== "details" && !room && noRoom}

        {room && view === "card" && links && (
          <div className="reception-grid">
            <div>
              <h2>Table card</h2>
              <p>
                Print a card for each table. Guests scan the QR code to send photos and notes.{" "}
                {!live && "Try it now: scan it with your phone or open the guest page in another tab."}
              </p>
              <InviteCard
                key={room.join_token}
                token={room.join_token}
                alias={links.alias}
                weddingId={wedding.id}
                mode={live ? "Live" : "Rehearsal"}
                names={names}
                newspaper={newspaper}
                analytics={{ ...analytics, surface: "invite" }}
              />
              {collection}
              {linkTools?.card}
            </div>
            <aside>
              <h3>Share with family</h3>
              {room.open && !full ? (
                <>
                  <p>Send the guest link, or ask for one more photo the morning after.</p>
                  <CopyLink
                    path={withGuestSource(links.join, "copied_link")}
                    prefix={
                      live
                        ? "Share a photo or leave a message for " + names + ". "
                        : "Help us rehearse for " + names + " by sharing a photo or a message. "
                    }
                    label="Copy invitation message"
                    analytics={analytics}
                    action="copy_invite"
                  />
                  <CopyLink
                    path={withGuestSource(links.join, "reminder")}
                    prefix="One more photo from yesterday? Add it to our wedding newspaper here. "
                    label="Copy reminder"
                    analytics={analytics}
                    action="copy_reminder"
                  />
                </>
              ) : (
                <p>Guests can still read the newspaper. They cannot send new photos or notes.</p>
              )}
              {linkTools?.invitation}
            </aside>
          </div>
        )}

        {room && view === "guest" && links && (
          <GuestSettings
            key={room.id}
            value={room.guest_style}
            title={newspaper}
            names={names}
            date={dateLine(wedding.wedding_date)}
            guestUrl={links.join}
            cover={cover}
            welcome={{ value: wedding.editor_note, save: actions.welcome }}
            save={(settings) => actions.presentation("guest", settings)}
          />
        )}

        {room && view === "game" && (
          <div className="reception-grid">
            <div data-tour="game">
              <HostGame key={room.id} room={room} partners={partners} refresh={refresh} saveQuestions={actions.game} />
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

        {room && inbox && links && view === "reception" && (
          <div className="reception-grid during">
            <div>
              <StoryInbox
                key={room.id}
                stories={stories}
                capacity={capacity}
                noteCapacity={room.note_capacity ?? inbox.noteCapacity}
                refresh={refresh}
                moderate={actions.moderate}
                erase={erase}
              />
              {collection}
              {linkTools?.review}
            </div>
            <ProjectorPanel
              inbox={inbox}
              preview={live && showingSamples ? links.screen + "?samples" : links.screen}
              title={newspaper}
              room={room}
              update={actions.screen}
              saveStyle={(settings) => actions.presentation("projector", settings)}
              setInterval={actions.interval}
              setScene={actions.scene}
              step={actions.step}
              more={
                <>
                  <CopyLink path={links.screen} label="Copy projector link" analytics={analytics} action="copy_screen" />
                  <p>
                    Choose Guest QR code to show a large table card on the projector. When submissions stop, the code
                    opens the newspaper.
                  </p>
                </>
              }
            />
          </div>
        )}

        {room && inbox && links && view === "newspaper" && (
          <>
            <div className="view-intro">
              <h2>Your newspaper</h2>
              <p>
                We&rsquo;ve laid out your pages from the approved photos, notes and game results. Change anything, then
                print or save a PDF. Your changes save as you go.
                {!live && " A rehearsal newspaper carries a watermark."}
              </p>
              {pending > 0 && (
                <button className="link" onClick={() => go("reception")}>
                  Review {pending} pending {pending === 1 ? "photo or note" : "photos and notes"}
                </button>
              )}
            </div>
            <NewspaperEditor
              key={room.id}
              pub={{ title: newspaper, date: dateLine(wedding.wedding_date), room: room.id, proof: !live, editorToken }}
              cover={{
                id: "opening",
                headline: names,
                caption: wedding.opening_story,
                byline: "",
                crop: wedding.crop,
                photo: wedding.cover_path ? "/api" + links.reader + "/photo/opening" : undefined,
              }}
              votes={voteResults(room, partners, showingSamples)}
              partners={partners}
              entries={approved}
              layout={data.layout}
              saveLayout={actions.layout}
            />
            {approvedPhotos.length > 0 && (
              <details className="manage-links">
                <summary>Pick the lead photo</summary>
                {approvedPhotos.map((story) => (
                  <div key={story.id} className="print-row">
                    {story.photo && <img src={story.photo} alt="" />}
                    <strong>{story.headline}</strong>
                    <button
                      className="link"
                      onClick={() =>
                        void run(
                          () => actions.moderate({ ...story, action: story.featured ? "unpin" : "pin" }),
                          story.featured ? "Lead photo removed." : "Lead photo chosen.",
                        )
                      }
                    >
                      {story.featured ? "Unpin lead" : "Pin as lead"}
                    </button>
                  </div>
                ))}
                <p className="sync">The lead photo comes first in the online newspaper and starts the projector loop.</p>
              </details>
            )}
          </>
        )}

        {room && inbox && view === "album" && (
          <div className="view-wide">
            <h2>Album</h2>
            <p>Every photo and note from your guests, including the ones you declined.</p>
            <Album room={room} stories={stories} partners={partners} />
            <DownloadPhotos weddingId={wedding.id} editorToken={editorToken} />
            <p className="sync">
              Includes every stored photo from this wedding, including private ones. Where available, the download
              uses the uncropped photo. Sample content is never included.
            </p>
          </div>
        )}

        {room && links && view === "share" && (
          <div className="reception-grid">
            <div>
              <h2>Share your newspaper</h2>
              <p>Anyone with the link can read your opening story and the approved photos online.</p>
              <CopyLink path={links.reader} label="Copy newspaper link" analytics={analytics} action="copy_reader" />
              <p>
                <a className="link" href={links.reader} target="_blank" rel="noreferrer">
                  Read online
                </a>
              </p>
            </div>
          </div>
        )}
      </section>
      {children}
    </>
  );
}

// Before → Details: who, when and where, and the opening story on the newspaper's first page.
function DetailsForm({ wedding, save }: { wedding: Wedding; save: (details: Details) => Promise<void> }) {
  const [form, setForm] = useState<Details>({
    partner_one: wedding.partner_one,
    partner_two: wedding.partner_two,
    wedding_date: wedding.wedding_date,
    publication: wedding.publication ?? "",
    venue: wedding.venue,
    opening_story: wedding.opening_story,
  });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = (patch: Partial<Details>) => {
    setForm((current) => ({ ...current, ...patch }));
    setNotice("");
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await save(form);
      setNotice("Details saved.");
    } catch (error) {
      // A conflict has no message: another tab saved this wedding first.
      setNotice(error instanceof Error && error.message ? error.message : "Could not save your details. Reload and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="wedding-tools settings details-form" onSubmit={submit} data-tour="details">
      <h2>Wedding details</h2>
      <fieldset disabled={busy}>
        <div className="pair">
          <label>
            First partner
            <input required maxLength={36} pattern=".*\S.*" value={form.partner_one}
              onChange={(e) => edit({ partner_one: e.target.value })} />
          </label>
          <label>
            Second partner
            <input required maxLength={36} pattern=".*\S.*" value={form.partner_two}
              onChange={(e) => edit({ partner_two: e.target.value })} />
          </label>
        </div>
        <label>
          Wedding date
          <input required type="date" min="1900-01-01" max="2200-12-31" value={form.wedding_date}
            onChange={(e) => edit({ wedding_date: e.target.value })} />
        </label>
        <label>
          Newspaper title <small>Optional</small>
          <input maxLength={60} value={form.publication} placeholder={suggestedTitle(form)}
            onChange={(e) => edit({ publication: e.target.value })} />
        </label>
        <label>
          Venue <small>Optional</small>
          <input maxLength={64} value={form.venue} placeholder="Venue or city"
            onChange={(e) => edit({ venue: e.target.value })} />
        </label>
        <label>
          Opening story <small>Optional</small>
          <textarea maxLength={280} rows={3} value={form.opening_story} placeholder="We met at a friend's barbecue in 2019…"
            onChange={(e) => edit({ opening_story: e.target.value })} />
        </label>
      </fieldset>
      <button className="btn" disabled={busy}>
        {busy ? "Saving…" : "Save details"}
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}

function CoverPhoto({ photo, save }: { photo?: string; save: (photo: Blob) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setNotice("");
    try {
      await save(await preparePhoto(file));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your cover photo. Try again.");
      setBusy(false);
    }
  }
  return (
    <div className="cover-photo" data-tour="cover">
      <h3>Cover photo</h3>
      <p>The first photo in your newspaper. Guests can see it on their page too.</p>
      {photo && <img src={photo} alt="Your cover photo" />}
      <label className="upload">
        <span className="link">{busy ? "Saving…" : photo ? "Change cover photo" : "Add a cover photo"}</span>
        <input
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {notice && <p role="alert">{notice}</p>}
    </div>
  );
}
