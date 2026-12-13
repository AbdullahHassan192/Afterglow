"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  readerPath,
  rehearsalLimit,
  screenLayouts, rotatesOne,
  screenPath,
  storyTextLimits,
  type Inbox,
  type Moderation,
  type ScreenChange,
  type StoryText,
} from "./shared";

type Story = Inbox["stories"][number];
const filters = ["Pending", "Published", "Archived"] as const;
const statuses = { pending: "Pending", approved: "Published", declined: "Declined", removed: "Removed" };
const messages = {
  pin: "Lead story pinned.",
  unpin: "Newest story leads again.",
  restore: "Story returned to pending.",
  save: "Changes saved.",
  approve: "Story published.",
  decline: "Story declined.",
  remove: "Story removed.",
};

export function StoryInbox({
  stories,
  refresh,
  moderate,
  erase,
  capacity = rehearsalLimit,
}: {
  capacity?: number;
  stories: Story[];
  erase?: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  moderate: (edit: Moderation) => Promise<void>;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Pending");
  const [selected, setSelected] = useState<Story>();
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const groups = {
    Pending: stories.filter((story) => story.status === "pending"),
    Published: stories.filter((story) => story.status === "approved"),
    Archived: stories.filter((story) => story.status === "declined" || story.status === "removed"),
  };
  const empty = {
    Pending: "New submissions will appear here.",
    Published: "Approved stories will appear here.",
    Archived: "Declined and removed stories will appear here.",
  };

  const queue = groups.Pending;
  const next = queue[(queue.findIndex((s) => s.id === selected?.id) + 1) % queue.length];
  return (
    <section className="invite-stories" aria-label="Inbox">
      <div className="invite-stories-title">
        <h3 tabIndex={-1} ref={heading}>
          Inbox
        </h3>
        <button type="button" className="link" onClick={() => void refresh()}>
          Refresh
        </button>
      </div>
      <p className="invite-count">
        {Math.max(0, capacity - stories.length)} of {capacity} {capacity === 5 ? "test " : ""}submissions remaining
      </p>
      {queue.length > 1 && filter === "Pending" && (
        <button className="btn red queue-start" onClick={() => setSelected(queue[0])}>
          Review {queue.length} stories
        </button>
      )}
      <div className="inbox-filters" role="group" aria-label="Filter stories">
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
            <li key={story.id}>
              <button
                type="button"
                className="invite-story-button"
                aria-label={"View story " + story.headline}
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
                    {story.featured ? "Lead story · " : ""}
                    {story.headline}
                  </strong>
                  <small>
                    {new Date(story.created_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                  <span>{filter === "Archived" ? statuses[story.status] : story.caption}</span>
                  {story.byline && <small>By {story.byline}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <StoryReview
          key={selected.id}
          story={selected}
          erase={erase}
          skip={
            selected.status === "pending" && next && next.id !== selected.id ? () => setSelected(next) : undefined
          }
          photo={stories.find((story) => story.id === selected.id)?.photo}
          close={() => setSelected(undefined)}
          moderate={async (edit) => {
            await moderate(edit);
            setNotice(messages[edit.action]);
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
}: {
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
      setError(error instanceof Error ? error.message : "Couldn't update this story. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className="pending-story-dialog"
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
        aria-label="Close story"
        disabled={busy}
        onClick={() => dialog.current?.close()}
      >
        ×
      </button>
      <p className="invite-count">{statuses[story.status]}</p>
      <h3 className={editable ? "sr-only" : ""} id={titleId}>
        {story.headline}
      </h3>
      <div className="review-content">
        {!photo || failed ? (
          <p role="alert">Photo unavailable. Close this story and refresh the inbox.</p>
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
              if (changed && copy.headline.trim()) void apply("save");
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Headline{" "}
                <input
                  value={copy.headline}
                  required
                  maxLength={storyTextLimits.headline}
                  onChange={(event) => setCopy({ ...copy, headline: event.target.value })}
                />
              </label>
              <label>
                Caption{" "}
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
              {error && <p role="alert">{error}</p>}
              {story.status === "pending" && (
                <small>Approval publishes to the newspaper, venue screen and PDF.</small>
              )}
              <div className="review-actions">
                {story.status === "pending" && (
                  <button
                    type="button"
                    className="btn red"
                    disabled={!photoReady || failed || !copy.headline.trim()}
                    onClick={() => void apply("approve")}
                  >
                    Approve and publish
                  </button>
                )}
                {skip && (
                  <button type="button" className="link" onClick={skip}>
                    Skip
                  </button>
                )}
                {story.status === "approved" && (
                  <button
                    className="link"
                    type="button"
                    disabled={changed}
                    onClick={() => apply(story.featured ? "unpin" : "pin")}
                  >
                    {story.featured ? "Unpin lead" : "Pin as lead"}
                  </button>
                )}
                {changed && (
                  <button type="submit" className="link" disabled={!changed || !copy.headline.trim()}>
                    Save changes
                  </button>
                )}
                {story.status === "pending" ? (
                  <button type="button" className="link" onClick={() => void apply("decline")}>
                    Decline
                  </button>
                ) : (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      if (confirm("Withdraw this story from the newspaper, venue screen and future PDFs?")) void apply("remove");
                    }}
                  >
                    Remove from newspaper
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        ) : (
          <div>
            {story.caption && <p>{story.caption}</p>}
            {story.byline && <small>By {story.byline}</small>}
            <div className="review-actions">
              <button disabled={busy} className="btn" onClick={() => apply("restore")}>
                Return to pending
              </button>
              {erase && (
                <button
                  disabled={busy}
                  className="link"
                  onClick={async () => {
                    if (!confirm("Permanently delete this story and photo? This cannot be undone.")) return;
                    setBusy(true);
                    try {
                      await erase(story.id);
                      close();
                    } catch {
                      setError("Couldn't delete this story. Refresh and try again.");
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

export function ScreenControls({
  inbox,
  update,
}: {
  inbox: Inbox;
  update: (change: ScreenChange) => Promise<void>;
}) {
  const layoutGroup = useId();
  const [pending, setPending] = useState<ScreenChange>();
  const [error, setError] = useState("");
  const layout = pending && "p_layout" in pending ? pending.p_layout : inbox.screen.screen_layout;
  const paused = pending && "p_paused" in pending ? pending.p_paused : inbox.screen.rotation_paused;

  async function change(settings: ScreenChange) {
    setPending(settings);
    setError("");
    try {
      await update(settings);
    } catch {
      setError("Couldn't update the venue screen. Try again.");
    } finally {
      setPending(undefined);
    }
  }

  return (
    <section className="screen-controls" aria-label="Screen">
      <h3>Venue display</h3>
      <fieldset disabled={!!pending}>
        <legend className="sr-only">Venue screen layout</legend>
        {Object.entries(screenLayouts).map(([value, label]) => (
          <label key={value} className={"layout-picker pick-"+value}>
            <input
              type="radio"
              name={layoutGroup}
              checked={layout === value}
              onChange={() => void change({ p_layout: value as keyof typeof screenLayouts })}
            />{" "}
            <span className="layout-sketch" aria-hidden="true"><i/><i/><i/></span>
            <span>{label}<small>{({single:"One photograph beside its story",broadsheet:"Lead story and rotating columns",cinema:"Dark screen with a headline overlay",album:"Framed print and an italic caption",gallery:"A rotating wall of guest photos"} as Record<string,string>)[value]}</small></span>
          </label>
        ))}
        {rotatesOne(layout) && (
          <button type="button" className="link" onClick={() => void change({ p_paused: !paused })}>
            {paused ? "Resume rotation" : "Pause rotation"}
          </button>
        )}
      </fieldset>
      <div className="invite-actions">
        <a className="link" href={screenPath(inbox.readerToken)} target="_blank" rel="noreferrer">
          Open venue screen
        </a>
        <a className="link" href={readerPath(inbox.readerToken)} target="_blank" rel="noreferrer">
          Read the newspaper
        </a>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
