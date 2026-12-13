"use client";

import { useEffect, useId, useRef, useState } from "react";
import { readerPath, rehearsalLimit, screenLayouts, screenPath, storyTextLimits,
  type Inbox, type Moderation, type ScreenChange, type StoryText } from "./shared";

type Story = Inbox["stories"][number];
const filters = ["Pending", "Published", "Archived"] as const;
const statuses = { pending: "Pending", approved: "Published", declined: "Declined", removed: "Removed" };
const messages = { pin: "Lead story pinned.", unpin: "Newest story leads again.", restore: "Story returned to pending.", save: "Changes saved.", approve: "Story published.", decline: "Story declined.", remove: "Story removed." };

export function StoryInbox({ stories, refresh, moderate }: {
  stories: Story[];
  refresh: () => Promise<void>;
  moderate: (edit: Moderation) => Promise<void>;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Pending");
  const [selected, setSelected] = useState<Story>();
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const groups = {
    Pending: stories.filter(story => story.status === "pending"),
    Published: stories.filter(story => story.status === "approved"),
    Archived: stories.filter(story => story.status === "declined" || story.status === "removed"),
  };
  const empty = { Pending: "New submissions will appear here.", Published: "Approved stories will appear here.", Archived: "Declined and removed stories will appear here." };

  return <section className="invite-stories" aria-label="Inbox">
    <div className="invite-stories-title">
      <h3 tabIndex={-1} ref={heading}>Inbox</h3>
      <button type="button" className="link" onClick={() => void refresh()}>Refresh</button>
    </div>
    <p className="invite-count">{stories.length} of {rehearsalLimit} test submissions used</p>
    <div className="inbox-filters" role="group" aria-label="Filter stories">
      {filters.map(item => <button type="button" key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
        {item} <span>{groups[item].length}</span>
      </button>)}
    </div>
    <p className="inbox-notice" role="status">{notice}</p>
    {!groups[filter].length ? <p>{empty[filter]}</p> :
      <ul>{groups[filter].map(story => <li key={story.id}>
        <button type="button" className="invite-story-button" aria-label={"View story " + story.headline}
          onClick={() => { setNotice(""); setSelected(story); }}>
          {story.photo && <img src={story.photo} alt="" loading="lazy" referrerPolicy="no-referrer" width={74} height={66} />}
          <span className="invite-story-copy">
            <strong>{story.headline}</strong>
            <span>{filter === "Archived" ? statuses[story.status] : story.caption}</span>
            {story.byline && <small>By {story.byline}</small>}
          </span>
        </button>
      </li>)}</ul>}
    {selected && <StoryReview story={selected} photo={stories.find(story => story.id === selected.id)?.photo}
      close={() => setSelected(undefined)} moderate={async edit => {
        await moderate(edit);
        setNotice(messages[edit.action]);
        if (edit.action !== "save") requestAnimationFrame(() => heading.current?.focus());
      }} />}
  </section>;
}

function StoryReview({ story, photo, close, moderate }: {
  story: Story;
  photo?: string;
  close: () => void;
  moderate: (edit: Moderation) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [copy, setCopy] = useState<StoryText>({ headline: story.headline, caption: story.caption, byline: story.byline });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editable = story.status === "pending" || story.status === "approved";
  const changed = copy.headline !== story.headline || copy.caption !== story.caption || copy.byline !== story.byline;
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function apply(action: Moderation["action"]) {
    setBusy(true);
    setError("");
    try {
      await moderate({ ...copy, id: story.id, revision: story.revision, action });
      dialog.current?.close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't update this story. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <dialog className="pending-story-dialog" ref={dialog} aria-labelledby={titleId}
    onClose={event => { event.stopPropagation(); close(); }} onCancel={event => { if (busy) event.preventDefault(); }}>
    <button type="button" className="close" aria-label="Close story" disabled={busy} onClick={() => dialog.current?.close()}>×</button>
    <p className="invite-count">{statuses[story.status]}</p>
    <h3 id={titleId}>{story.headline}</h3>
    {photo && <img src={photo} alt="Submitted wedding photo" referrerPolicy="no-referrer" />}
    {editable ? <form className="story-review" onSubmit={event => {
      event.preventDefault();
      if (changed && copy.headline.trim()) void apply("save");
    }}>
      <fieldset disabled={busy}>
        <label>Headline <input value={copy.headline} required maxLength={storyTextLimits.headline}
          onChange={event => setCopy({ ...copy, headline: event.target.value })} /></label>
        <label>Caption <textarea value={copy.caption} rows={2} maxLength={storyTextLimits.caption}
          onChange={event => setCopy({ ...copy, caption: event.target.value })} /></label>
        <label>Byline <input value={copy.byline} maxLength={storyTextLimits.byline}
          onChange={event => setCopy({ ...copy, byline: event.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="review-actions">
          {story.status === "pending" && <button type="button" className="btn red" disabled={!copy.headline.trim()}
            onClick={() => void apply("approve")}>Approve and publish</button>}
          <button type="submit" className="link" disabled={!changed || !copy.headline.trim()}>Save changes</button>
          {story.status === "pending"
            ? <button type="button" className="link" onClick={() => void apply("decline")}>Decline</button>
            : <button type="button" className="link" onClick={() => {
              if (confirm("Remove this story from the paper and venue screen?")) void apply("remove");
            }}>Remove from paper</button>}
        </div>
      </fieldset>
    </form> : <>
      {story.caption && <p>{story.caption}</p>}
      {story.byline && <small>By {story.byline}</small>}
    </>}
  </dialog>;
}

export function ScreenControls({ inbox, update }: { inbox: Inbox; update: (change: ScreenChange) => Promise<void> }) {
  const layoutGroup = useId();
  const [pending, setPending] = useState<ScreenChange>();
  const [error, setError] = useState("");
  const layout = pending && "p_layout" in pending ? pending.p_layout : inbox.screen.screen_layout;
  const paused = pending && "p_paused" in pending ? pending.p_paused : inbox.screen.rotation_paused;

  async function change(settings: ScreenChange) {
    setPending(settings);
    setError("");
    try { await update(settings); }
    catch { setError("Couldn't update the venue screen. Try again."); }
    finally { setPending(undefined); }
  }

  return <section className="screen-controls" aria-label="Screen">
    <h3>Screen</h3>
    <fieldset disabled={!!pending}>
      <legend className="sr-only">Venue screen layout</legend>
      {Object.entries(screenLayouts).map(([value, label]) => <label key={value}>
        <input type="radio" name={layoutGroup} checked={layout === value}
          onChange={() => void change({ p_layout: value as keyof typeof screenLayouts })} /> {label}
      </label>)}
      {layout === "single" && <button type="button" className="link" onClick={() => void change({ p_paused: !paused })}>
        {paused ? "Resume rotation" : "Pause rotation"}
      </button>}
    </fieldset>
    <div className="invite-actions">
      <a className="link" href={screenPath(inbox.readerToken)} target="_blank" rel="noreferrer">Open venue screen</a>
      <a className="link" href={readerPath(inbox.readerToken)} target="_blank" rel="noreferrer">Read the paper</a>
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
