"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  readerPath,
  rehearsalLimit,
  screenLayouts,
  screenFields,
  screenPath,
  storyTextLimits,
  type Inbox,
  type Moderation,
  type ScreenChange,
  type ScreenSettings,
  type StoryText,
} from "./shared";
import { Select } from "../ui/select";
import { confirmAction } from "../ui/confirm";
import { Toggle } from "../ui/controls";
import { firstRealPhoto, tourSignal } from "../studio/tour/steps";

type Story = Inbox["stories"][number];
// Two states after review, one word each: Approved (on the projector, online and in print) and Declined.
const filters = ["Pending", "Approved", "Declined", "All"] as const;
const statuses = { pending: "Pending", approved: "Approved", declined: "Declined", removed: "Declined" };
const messages = {
  pin: "Lead photo pinned.",
  unpin: "Newest photo leads again.",
  restore: "Returned to pending.",
  save: "Changes saved.",
  approve: "Approved. It's on the projector now.",
  decline: "Declined.",
  remove: "Declined. It's off the projector now.",
};

export function StoryInbox({
  stories,
  moderate,
  erase,
  capacity = rehearsalLimit,
  noteCapacity,
  showLimits = true,
}: {
  capacity?: number;
  // The rehearsal studio shows its limits in the header instead.
  showLimits?: boolean;
  noteCapacity?: number;
  stories: Story[];
  erase?: (id: string) => Promise<void>;
  // The inbox refreshes itself every few seconds, so the list needs no Refresh button.
  refresh?: () => Promise<void>;
  moderate: (edit: Moderation) => Promise<void>;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Pending");
  const [selected, setSelected] = useState<Story>();
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  // A real guest's photo goes above the sample content waiting for review.
  const groups = {
    Pending: stories
      .filter((story) => story.status === "pending")
      .sort((a, b) => Number(!!a.sample) - Number(!!b.sample)),
    Approved: stories.filter((story) => story.status === "approved"),
    Declined: stories.filter((story) => story.status === "declined" || story.status === "removed"),
    All: stories,
  };
  const empty = {
    Pending: "New photos and notes will appear here.",
    Approved: "Approved photos and notes will appear here.",
    Declined: "Declined photos and notes will appear here.",
    All: "Every photo and note from your guests will appear here.",
  };

  // Sample content never uses up the rehearsal's limits.
  const real = stories.filter((story) => !story.sample);
  // The tour points at the couple's own first photo. Among sample content it is also marked out.
  const yours = firstRealPhoto(stories)?.id;
  const markYours = stories.some((story) => story.sample);
  const queue = groups.Pending;
  const position = queue.findIndex((s) => s.id === selected?.id);
  const next = queue[(position + 1) % queue.length];
  const [acting, setActing] = useState("");
  // Approve or decline straight from the list, without opening the review.
  async function quick(story: Story, action: "approve" | "decline") {
    setActing(story.id);
    setNotice("");
    try {
      await moderate({ id: story.id, revision: story.revision, action, headline: story.headline, caption: story.caption, byline: story.byline });
      const printed = story.isMessage && action === "approve";
      setNotice(printed ? "Note approved for your newspaper." : messages[action]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't update this photo or note. Try again.");
    } finally {
      setActing("");
    }
  }
  return (
    <section className="invite-stories" aria-label="Review photos & notes">
      <div className="invite-stories-title">
        <h3 tabIndex={-1} ref={heading}>
          Review photos &amp; notes
        </h3>
      </div>
      {showLimits && (
        <p className="invite-count">
          {noteCapacity
            ? Math.max(0, capacity - real.filter((story) => !story.isMessage).length) +
              " photos and " +
              Math.max(0, noteCapacity - real.filter((story) => story.isMessage).length) +
              " notes left."
            : Math.max(0, capacity - real.length) + " of " + capacity + " photos and notes left."}
        </p>
      )}
      {queue.length > 0 && filter === "Pending" && (
        <button className="btn queue-start" onClick={() => setSelected(queue[0])}>
          {queue.length === 1 ? (queue[0].isMessage ? "Review 1 note" : "Review 1 photo") : `Review ${queue.length} photos and notes`}
        </button>
      )}
      <div className="inbox-filters tabs" role="group" aria-label="Filter photos and notes">
        {filters.map((item) => (
          <button type="button" key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item} <span>{groups[item].length}</span>
          </button>
        ))}
      </div>
      <p className="inbox-notice" role="status">
        {notice}
      </p>
      {!groups[filter].length ? (
        <p>{empty[filter]}</p>
      ) : (
        <ul>
          {groups[filter].map((story) => (
            <li
              key={story.id}
              className={markYours && story.id === yours ? "story-yours" : undefined}
              data-tour={story.id === yours ? "your-photo" : undefined}
            >
              <button
                type="button"
                className="invite-story-button"
                aria-label={story.isMessage ? "View message from " + (story.byline || "guest") : "View story " + story.headline}
                onClick={() => {
                  setNotice("");
                  setSelected(story);
                }}
              >
                {story.photo && (
                  <img
                    src={story.photo}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    width={74}
                    height={66}
                  />
                )}
                <span className="invite-story-copy">
                  <strong>
                    {story.headline}
                    {story.featured && <span className="sample-tag">Lead photo</span>}
                    {story.sample && <span className="sample-tag">Sample</span>}
                  </strong>
                  <small>
                    {new Date(story.created_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                  {filter === "All" || filter === "Declined" ? (
                    <span className={"story-status is-" + story.status}>{statuses[story.status]}</span>
                  ) : (
                    <span>{story.caption}</span>
                  )}
                  {story.byline && <small>By {story.byline}</small>}
                </span>
              </button>
              {story.status === "pending" && (
                <span className="row-actions">
                  <button type="button" className="btn small" disabled={acting === story.id || (!story.isMessage && !story.headline.trim())}
                    aria-label={"Approve " + (story.isMessage ? "note from " + (story.byline || "guest") : story.headline)}
                    onClick={() => void quick(story, "approve")}>
                    Approve
                  </button>
                  <button type="button" className="btn danger small" disabled={acting === story.id}
                    aria-label={"Decline " + (story.isMessage ? "note from " + (story.byline || "guest") : story.headline)}
                    onClick={() => void quick(story, "decline")}>
                    Decline
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <StoryReview
          key={selected.id}
          story={selected}
          erase={erase}
          place={selected.status === "pending" && position >= 0 ? { index: position + 1, total: queue.length, next: next && next.id !== selected.id ? next : undefined } : undefined}
          skip={
            selected.status === "pending" && next && next.id !== selected.id ? () => setSelected(next) : undefined
          }
          photo={stories.find((story) => story.id === selected.id)?.photo}
          close={() => setSelected(undefined)}
          moderate={async (edit) => {
            await moderate(edit);
            const printNotice = edit.action === "approve" ? "Note approved for your newspaper."
              : edit.action === "remove" ? "Note removed from your newspaper." : undefined;
            setNotice(selected.isMessage && printNotice ? printNotice : messages[edit.action]);
            if ((edit.action === "approve" || edit.action === "decline") && next && next.id !== edit.id)
              setSelected(next);
            else {
              setSelected(undefined);
              requestAnimationFrame(() => heading.current?.focus());
            }
          }}
        />
      )}
    </section>
  );
}

function StoryReview({
  story,
  photo,
  close,
  moderate,
  skip,
  erase,
  place,
}: {
  // Where this story sits in the pending queue, and what comes after it.
  place?: { index: number; total: number; next?: Story };
  erase?: (id: string) => Promise<void>;
  skip?: () => void;
  story: Story;
  photo?: string;
  close: () => void;
  moderate: (edit: Moderation) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [photoReady, setPhotoReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copy, setCopy] = useState<StoryText>({
    headline: story.headline,
    caption: story.caption,
    byline: story.byline,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editable = story.status === "pending" || story.status === "approved";
  const valid = !!copy.headline.trim() && (!story.isMessage || !!copy.caption.trim());
  const changed =
    copy.headline !== story.headline || copy.caption !== story.caption || copy.byline !== story.byline;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function apply(action: Moderation["action"]) {
    setBusy(true);
    setError("");
    try {
      await moderate({ ...copy, id: story.id, revision: story.revision, action });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't update this photo or note. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className={"pending-story-dialog" + (story.isMessage ? " message-review" : "")}
      ref={dialog}
      aria-labelledby={titleId}
      onClose={(event) => {
        event.stopPropagation();
        close();
      }}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
    >
      <button
        type="button"
        className="close"
        aria-label="Close"
        disabled={busy}
        onClick={() => dialog.current?.close()}
      >
        ×
      </button>
      <p className="invite-count">
        {place ? `${place.index} of ${place.total} to review` : statuses[story.status]}
        {story.sample && <span className="sample-tag">Sample</span>}
      </p>
      {story.sample && <p className="sync">This is sample content. Try approving or declining it to see how review works.</p>}
      <h3 id={titleId}>
        {story.headline}
      </h3>
      <div className="review-content">
        {story.isMessage ? null : !photo || failed ? (
          <p role="alert">Photo unavailable. Close it and refresh.</p>
        ) : (
          <img
            src={photo}
            onLoad={() => setPhotoReady(true)}
            onError={() => setFailed(true)}
            style={{ objectPosition: (story.crop ?? 50) + "% " + (story.crop ?? 50) + "%" }}
            alt="Submitted wedding photo"
            referrerPolicy="no-referrer"
          />
        )}
        {editable ? (
          <form
            className="story-review"
            onSubmit={(event) => {
              event.preventDefault();
              if (changed && valid) void apply("save");
            }}
          >
            <fieldset disabled={busy}>
              {error && <p role="alert">{error}</p>}
              {story.status === "pending" && (
                <small>{story.isMessage ? "Approving adds this note to your newspaper." : "Approving puts this photo on the projector and in your newspaper."}</small>
              )}
              <div className="review-actions">
                {story.status === "pending" && (
                  <button
                    type="button"
                    className="btn"
                    disabled={!valid || (!story.isMessage && (!photoReady || failed))}
                    onClick={() => void apply("approve")}
                  >
                    Approve
                  </button>
                )}
                {story.status === "approved" && !story.isMessage && (
                  <button
                    className="btn secondary small"
                    type="button"
                    disabled={changed}
                    onClick={() => apply(story.featured ? "unpin" : "pin")}
                  >
                    {story.featured ? "Unpin lead" : "Pin as lead"}
                  </button>
                )}
                {changed && (
                  <button type="submit" className="btn secondary small" disabled={!valid}>
                    Save changes
                  </button>
                )}
                {story.status === "pending" ? (
                  <button type="button" className="btn danger" onClick={() => void apply("decline")}>
                    Decline
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={async () => {
                      if (
                        await confirmAction(
                          story.isMessage
                            ? { title: "Remove this note from print?", message: "It won't appear in future PDFs of your newspaper.", confirm: "Remove from print" }
                            : {
                                title: "Take this photo off screen?",
                                message: "It leaves the projector, the online newspaper and future PDFs. The photo stays in your collection.",
                                confirm: "Take off screen",
                              },
                        )
                      )
                        void apply("remove");
                    }}
                  >
                    {story.isMessage ? "Remove from print" : "Take off screen"}
                  </button>
                )}
                {skip && (
                  <button type="button" className="link review-skip" onClick={skip}>
                    Skip for now
                  </button>
                )}
              </div>
              {place?.next && (
                <small className="review-next">
                  Next: {place.next.isMessage ? "a note" + (place.next.byline ? " from " + place.next.byline : "") : place.next.headline}
                </small>
              )}
              {!story.isMessage && <label>
                Headline{" "}
                <input
                  value={copy.headline}
                  required
                  maxLength={storyTextLimits.headline}
                  onChange={(event) => setCopy({ ...copy, headline: event.target.value })}
                />
              </label>}
              <label>
                {story.isMessage ? "Message" : "Caption"}{" "}
                <textarea
                  value={copy.caption}
                  rows={2}
                  maxLength={storyTextLimits.caption}
                  onChange={(event) => setCopy({ ...copy, caption: event.target.value })}
                />
              </label>
              <label>
                Byline{" "}
                <input
                  value={copy.byline}
                  maxLength={storyTextLimits.byline}
                  onChange={(event) => setCopy({ ...copy, byline: event.target.value })}
                />
              </label>
            </fieldset>
          </form>
        ) : (
          <div>
            {story.caption && <p>{story.caption}</p>}
            {story.byline && <small>By {story.byline}</small>}
            <div className="review-actions">
              <button disabled={busy} className="btn secondary small" onClick={() => apply("restore")}>
                Return to pending
              </button>
              {erase && (
                <button
                  disabled={busy}
                  className="btn danger small"
                  onClick={async () => {
                    if (
                      !(await confirmAction({
                        title: story.isMessage ? "Delete this note for good?" : "Delete this photo for good?",
                        message: "This cannot be undone.",
                        confirm: "Delete permanently",
                      }))
                    )
                      return;
                    setBusy(true);
                    try {
                      await erase(story.id);
                      close();
                    } catch {
                      setError("Couldn't delete this photo or note. Refresh and try again.");
                      setBusy(false);
                    }
                  }}
                >
                  Delete permanently
                </button>
              )}
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
    </dialog>
  );
}

export function screenRequest(change:ScreenChange){
 return "p_layout" in change?{action:"layout",layout:change.p_layout}:"p_paused" in change?{action:"rotation",paused:change.p_paused}:"p_count" in change?{action:"count",count:change.p_count}:{action:"approval",auto:change.p_auto};
}
export function ScreenControls({
  inbox,
  update,
  children,
  more,
  links = true,
  slideshow = true,
}: {
  inbox: Inbox;
  // The studio shows automatic approval in Reception and pausing with its own slideshow row.
  slideshow?: boolean;
  update: (change: ScreenChange) => Promise<void>;
  // The studio shows its own, larger Open projector button beside the preview.
  links?: boolean;
  // Extra everyday controls, such as slide duration, shown under the layouts.
  children?: ReactNode;
  // When given, photos per slide and these controls go under "More projector options".
  more?: ReactNode;
}) {
  const layoutGroup = useId();
  // The latest choice shows at once, even before the save returns. Controls stay usable while it saves.
  const [pending, setPending] = useState<Partial<ScreenSettings>>({});
  const [error, setError] = useState("");
  const latest = useRef(0);
  const screen = { ...inbox.screen, ...pending };
  const layout = screen.screen_layout;
  const paused = screen.rotation_paused;

  async function change(settings: ScreenChange) {
    const id = ++latest.current;
    setPending((current) => ({ ...current, ...screenFields(settings) }));
    setError("");
    try {
      await update(settings);
      if ("p_layout" in settings) tourSignal("layout-changed");
    } catch {
      setError("Couldn't update the projector. Try again.");
    } finally {
      if (id === latest.current) setPending({});
    }
  }

  return (
    <section className="screen-controls" aria-label="Screen" data-tour={links ? "projector" : undefined}>
      <fieldset>
        <legend className="sr-only">Projector layout</legend>
        {slideshow && <Toggle
          className="approval-mode"
          checked={!!screen.auto_approve}
          onChange={(auto) => void change({ p_auto: auto })}
          label="Approve new photos automatically"
          description={
            screen.auto_approve
              ? "New photos go straight to the projector and online newspaper. Notes still need review."
              : "You or your helper approve each photo before it appears."
          }
        />}
        <h3 className="layout-heading">{more !== undefined ? "Layout" : "Projector"}</h3>
        {inbox.screen.projector_style?.custom && <p>Your custom layout is on. To use a preset, turn it off under More projector options, in Custom projector layout.</p>}
        {!inbox.screen.projector_style?.custom&&Object.entries(screenLayouts).map(([value, label]) => (
          <label key={value} className={"layout-picker pick-"+value}>
            <input
              className="sr-only"
              type="radio"
              name={layoutGroup}
              checked={layout === value}
              onChange={() => void change({ p_layout: value as keyof typeof screenLayouts })}
            />{" "}
            <span className="layout-sketch" aria-hidden="true"><i/><i/><i/></span>
            <span>{label}<small>{({single:"One photograph beside its story",broadsheet:"Newspaper columns with headlines",cinema:"Dark screen with a headline overlay",album:"Framed print and an italic caption",gallery:"A rotating wall of guest photos"} as Record<string,string>)[value]}</small></span>
          </label>
        ))}
        {!more&&(!inbox.screen.projector_style?.custom&&(layout==="gallery"||layout==="broadsheet"))&&<label>Photos per slide <Select value={screen.screen_count??3} onChange={e=>void change({p_count:+e.target.value})}>{Array.from({length:12},(_,i)=><option key={i}>{i+1}</option>)}</Select></label>}
        {slideshow && (
          <button type="button" className="btn secondary" onClick={() => void change({ p_paused: !paused })}>
            {paused ? "Resume slideshow" : "Pause slideshow"}
          </button>
        )}
      </fieldset>
      {children}
      {links && <div className="invite-actions">
        <a
          className="link"
          href={screenPath(inbox.readerToken)}
          target="_blank"
          rel="noreferrer"
          onClick={() => tourSignal("screen-opened")}
        >
          Open projector
        </a>
        <a className="link" href={readerPath(inbox.readerToken)} target="_blank" rel="noreferrer">
          Read the newspaper
        </a>
      </div>}
      {more !== undefined && (
        <details className="more-projector">
          <summary>More projector options</summary>
          {!inbox.screen.projector_style?.custom && (layout === "gallery" || layout === "broadsheet") && (
            <label>
              Photos per slide{" "}
              <Select value={screen.screen_count ?? 3}
                onChange={(e) => void change({ p_count: +e.target.value })}>
                {Array.from({ length: 12 }, (_, i) => <option key={i}>{i + 1}</option>)}
              </Select>
            </label>
          )}
          {more}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
