"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useAnalyticsView } from "../analytics/browser";
import { withGuestSource } from "../analytics/events";
import { InviteCard } from "../guest/invite";
import { StoryInbox } from "../guest/inbox";
import { samplesVisible } from "../guest/shared";
import { CoverSheet, type Entry } from "../composer";
import { DateField } from "../date-field";
import { voteResults } from "../vote-results";
import { Range, Toggle } from "../ui/controls";
import { confirmAction } from "../ui/confirm";
import { DownloadPhotos } from "./download-photos";
import { HostGame } from "./game";
import { NewspaperEditor } from "./newspaper";
import { GuestSettings } from "./presentation-settings";
import { ProjectorPanel } from "./projector-panel";
import { SampleContentSwitch } from "./sample-switch";
import { type StudioView } from "./sections";
import { CopyLink, StudioHeader, StudioNav } from "./studio-chrome";
import { isLive, studioAnalytics, studioLinks, type Details, type StudioActions, type StudioData, type StudioSource } from "./studio-data";
import { couple, dateLine, preparePhoto, suggestedTitle, title, type Wedding } from "./wedding";

const sampleCoverPhoto = "/weddings/sample/exit-confetti.webp";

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
  // A rehearsal newspaper starts with a sample cover so the first page isn't blank.
  const sampleCover = !live && showingSamples;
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
          .join(" and ") + " used"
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

  // What guests can send and whether it needs review are reception settings, so they live together in Reception.
  const autoApprove = !!inbox?.screen.auto_approve;
  const collection = room && (
    <div className="collection">
      <Toggle
        checked={room.open}
        onChange={(open) => void run(() => actions.submissions(open), open ? "Guests can send photos again." : "Submissions paused.")}
        label="Guests can send photos and notes"
        description={
          !room.open
            ? "Paused. Guests can still read the newspaper."
            : full
              ? "Full. Guests can still read the newspaper."
              : "Turn this off to pause new photos and notes."
        }
      />
      {inbox && (
        <Toggle
          checked={autoApprove}
          onChange={(auto) =>
            void run(() => actions.screen({ p_auto: auto }), auto ? "New photos are approved automatically." : "You approve each new photo.")
          }
          label="Approve new photos automatically"
          description={
            autoApprove
              ? "New photos go straight to the projector and online newspaper. Notes still need review."
              : "You or your helper approve each photo before it appears."
          }
        />
      )}
    </div>
  );
  const reviewLabel = "Review " + pending + " " + (pending === 1 ? "photo or note" : "photos and notes");
  const dateline = [wedding.wedding_date ? dateLine(wedding.wedding_date) : "", wedding.venue.trim()]
    .filter(Boolean)
    .join(", ");
  const lead = approvedPhotos.find((story) => story.featured);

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
        extra={
          room && (
            <SampleContentSwitch
              on={showingSamples}
              live={live}
              hasGuests={real.length > 0}
              weddingDate={wedding.wedding_date}
              set={actions.samples}
            />
          )
        }
      />
      <StudioNav view={view} go={go} />
      <section className="reception" aria-label="Wedding studio">
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="btn secondary small" onClick={refresh}>
              Try again
            </button>
          </p>
        )}
        {notice && <p role="status">{notice}</p>}

        {view === "details" && (
          <DetailsView
            key={wedding.id}
            wedding={wedding}
            cover={cover}
            sampleCover={sampleCover}
            proof={!live}
            inside={approved}
            actions={actions}
            report={setNotice}
          />
        )}

        {view !== "details" && !room && noRoom}

        {room && view === "card" && links && (
          <div className="card-view">
            <h2>Table card</h2>
            <p>
              Guests scan the QR code to send photos and notes. No app to install.{" "}
              {!live && "Try it now: scan it with your phone camera, or open the guest page."}
            </p>
            <InviteCard
              key={room.join_token}
              token={room.join_token}
              alias={links.alias}
              weddingId={wedding.id}
              mode={live ? "Live" : "Rehearsal"}
              names={names}
              newspaper={newspaper}
              dateline={dateline}
              analytics={{ ...analytics, surface: "invite" }}
              extra={
                <section className="card-share" aria-labelledby="card-share-title">
                  <h3 id="card-share-title">Share without the card</h3>
                  {room.open && !full ? (
                    <>
                      <p>Send the guest link to family who can&rsquo;t scan the card, or ask for one more photo the morning after.</p>
                      <div className="actions">
                        <CopyLink
                          path={withGuestSource(links.join, "copied_link")}
                          prefix={
                            live
                              ? "Share a photo or leave a message for " + names + ". "
                              : "Help us rehearse for " + names + " by sharing a photo or a message. "
                          }
                          label="Copy message for guests"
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
                      </div>
                    </>
                  ) : (
                    <p>
                      {room.open ? "Submissions are full." : "Submissions are paused."} Guests can still read the
                      newspaper. Change this under Reception.
                    </p>
                  )}
                  {linkTools?.invitation}
                </section>
              }
            />
            {linkTools?.card}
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
            addCover={() => go("details")}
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
          <>
            <div className="reception-grid during">
              <div>
                <StoryInbox
                  key={room.id}
                  stories={stories}
                  capacity={capacity}
                  noteCapacity={room.note_capacity ?? inbox.noteCapacity}
                  moderate={actions.moderate}
                  erase={erase}
                  showLimits={live}
                />
              </div>
              <aside className="reception-side">
                {collection}
                <div className="reception-download">
                  <DownloadPhotos weddingId={wedding.id} editorToken={editorToken} />
                  <p className="sync">
                    Every photo guests sent, including declined ones, uncropped where available. Sample content is
                    never included.
                  </p>
                </div>
                {linkTools?.review}
              </aside>
            </div>
          </>
        )}

        {room && inbox && links && view === "projector" && (
          <>
            <ProjectorPanel
              inbox={inbox}
              preview={live && showingSamples ? links.screen + "?samples" : links.screen}
              screen={links.screen}
              reader={links.reader}
              title={newspaper}
              room={room}
              update={actions.screen}
              saveStyle={(settings) => actions.presentation("projector", settings)}
              setInterval={actions.interval}
              setScene={actions.scene}
              step={actions.step}
              copyLink={<CopyLink path={links.screen} label="Copy projector link" analytics={analytics} action="copy_screen" />}
              more={
                <p>
                  Choose Guest QR code to show a large table card on the projector. When submissions stop, the code
                  opens the newspaper.
                </p>
              }
              hint={
                !live && (
                  <>
                    Send a photo from your phone and approve it under Reception. It appears here and on the big screen.{" "}
                    {pending > 0 && (
                      <button className="link" onClick={() => go("reception")}>
                        {reviewLabel}
                      </button>
                    )}
                  </>
                )
              }
            />
          </>
        )}

        {room && inbox && links && view === "newspaper" && (
          <>
            <div className="view-intro">
              <div>
                <h2>Your newspaper</h2>
                <p>
                  We&rsquo;ve laid out your pages from the approved photos, notes and game results. Change anything,
                  then print or save a PDF. Your changes save as you go.
                  {!live && " A rehearsal newspaper carries a watermark."}
                </p>
                {pending > 0 && (
                  <button className="btn secondary small" onClick={() => go("reception")}>
                    {reviewLabel}
                  </button>
                )}
              </div>
              <div className="newspaper-share">
                <h3>Read online</h3>
                <p>Anyone with the link can read your front page and the approved photos.</p>
                <div className="actions">
                  <CopyLink path={links.reader} label="Copy newspaper link" analytics={analytics} action="copy_reader" />
                  <a className="link" href={links.reader} target="_blank" rel="noreferrer">
                    Open online newspaper
                  </a>
                </div>
              </div>
            </div>
            <NewspaperEditor
              key={room.id}
              pub={{ title: newspaper, date: dateline || dateLine(wedding.wedding_date), room: room.id, proof: !live, editorToken }}
              editDetails={() => go("details")}
              cover={{
                id: "opening",
                headline: names + " tie the knot",
                caption: wedding.opening_story,
                byline: "",
                crop: wedding.crop,
                photo: wedding.cover_path
                  ? "/api" + links.reader + "/photo/opening"
                  : sampleCover
                    ? sampleCoverPhoto
                    : undefined,
                sample: !wedding.cover_path && sampleCover,
              }}
              votes={voteResults(room, partners, showingSamples)}
              partners={partners}
              entries={approved}
              layout={data.layout}
              saveLayout={actions.layout}
              lead={
                approvedPhotos.length
                  ? {
                      photos: approvedPhotos,
                      current: lead?.id,
                      choose: (id) => {
                        const story = stories.find((item) => item.id === (id ?? lead?.id));
                        if (!story) return;
                        void run(
                          () => actions.moderate({ ...story, action: id ? "pin" : "unpin" }),
                          id ? "Lead photo chosen." : "The newest photo leads again.",
                        );
                      },
                    }
                  : undefined
              }
            />
          </>
        )}
      </section>
      {children}
    </>
  );
}

// Before → Details: the form, with the newspaper's front page beside it showing every change as it's typed.
function DetailsView({
  wedding,
  cover,
  sampleCover,
  proof,
  inside,
  actions,
  report,
}: {
  wedding: Wedding;
  cover?: string;
  sampleCover: boolean;
  proof: boolean;
  inside: Entry[];
  actions: StudioActions;
  report: (notice: string) => void;
}) {
  const [draft, setDraft] = useState<Details | null>(null);
  const [cropDraft, setCropDraft] = useState<{ path: string | null; value: number } | null>(null);
  const shown = { ...wedding, ...draft };
  const crop = cropDraft && cropDraft.path === wedding.cover_path ? cropDraft.value : wedding.crop;
  return (
    <div className="reception-grid">
      <DetailsForm wedding={wedding} save={actions.details} onChange={setDraft} />
      <aside className="details-aside">
        <div className="cover-preview">
          <small>Front page preview</small>
          <CoverSheet
            title={title(shown)}
            date={dateLine(shown.wedding_date)}
            proof={proof}
            alt={cover ? "Your cover photo" : ""}
            inside={inside}
            cover={{
              id: "opening",
              headline: (couple(shown) || "Your names") + " tie the knot",
              caption: shown.opening_story,
              byline: "",
              crop,
              photo: cover ?? (sampleCover ? sampleCoverPhoto : undefined),
              sample: !cover && sampleCover,
            }}
          />
        </div>
        <CoverPhoto
          key={wedding.cover_path ?? "none"}
          photo={cover}
          crop={wedding.crop}
          save={actions.cover}
          saveCrop={actions.coverCrop}
          remove={actions.removeCover}
          report={report}
          preview={(value) => setCropDraft({ path: wedding.cover_path ?? null, value })}
        />
      </aside>
    </div>
  );
}

// Before → Details: who, when and where, and the opening story on the newspaper's first page.
function DetailsForm({
  wedding,
  save,
  onChange,
}: {
  wedding: Wedding;
  save: (details: Details) => Promise<void>;
  onChange?: (details: Details) => void;
}) {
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
    const next = { ...form, ...patch };
    setForm(next);
    onChange?.(next);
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
        <DateField label={<>Wedding date <small>(optional)</small></>} value={form.wedding_date} onChange={(wedding_date) => edit({ wedding_date })} />
        <label>
          <span>
            Newspaper title <small>(optional)</small>
          </span>
          <input maxLength={60} value={form.publication} placeholder={suggestedTitle(form)}
            onChange={(e) => edit({ publication: e.target.value })} />
        </label>
        <label>
          <span>
            Venue <small>(optional)</small>
          </span>
          <input maxLength={64} value={form.venue} placeholder="Venue or city"
            onChange={(e) => edit({ venue: e.target.value })} />
        </label>
        <label>
          <span>
            Opening story <small>(optional)</small>
          </span>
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

function CoverPhoto({
  photo,
  crop: savedCrop,
  save,
  saveCrop,
  remove,
  report,
  preview,
}: {
  photo?: string;
  crop: number;
  save: (photo: Blob) => Promise<void>;
  saveCrop?: (crop: number) => Promise<void>;
  remove?: () => Promise<void>;
  // Saving a new cover remounts this panel, so results are announced by the studio.
  report: (notice: string) => void;
  // Shows the crop on the front page preview while the slider moves.
  preview?: (crop: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [crop, setCrop] = useState(savedCrop);
  async function attempt(action: () => Promise<void>, done: string, failed: string) {
    setBusy(true);
    setNotice("");
    report("");
    try {
      await action();
      if (done) report(done);
    } catch (error) {
      setNotice(error instanceof Error && error.message ? error.message : failed);
    } finally {
      setBusy(false);
    }
  }
  const upload = (file: File) =>
    attempt(async () => save(await preparePhoto(file)), "", "Could not save your cover photo. Try again.");
  return (
    <div className="cover-photo" data-tour="cover">
      <h3>Cover photo</h3>
      <p>The first photo in your newspaper. Guests can see it on their page too.</p>
      {photo && saveCrop && (
        <div className="cover-crop">
          <label>
            Crop position
            <Range
              min={0}
              max={100}
              value={crop}
              disabled={busy}
              onChange={(event) => {
                setCrop(Number(event.target.value));
                preview?.(Number(event.target.value));
                setNotice("");
              }}
            />
          </label>
          {crop !== savedCrop && (
            <button
              className="btn secondary small"
              disabled={busy}
              onClick={() => void attempt(() => saveCrop(crop), "Crop saved.", "Could not save the crop. Try again.")}
            >
              Save crop
            </button>
          )}
        </div>
      )}
      <div className="cover-actions">
        <label className="upload">
          <span className="btn secondary small">{busy ? "Saving…" : photo ? "Change cover photo" : "Add a cover photo"}</span>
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
        {photo && remove && (
          <button
            className="btn danger small"
            disabled={busy}
            onClick={async () => {
              if (await confirmAction({ title: "Remove the cover photo?", message: "It comes off your newspaper's front page and the guest page.", confirm: "Remove photo" }))
                void attempt(remove, "Cover photo removed.", "Could not remove the cover photo. Try again.");
            }}
          >
            Remove
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
