"use client";
import { useState, useEffect, useRef, type CSSProperties } from "react";
import { get, del } from "idb-keyval";
import type { VoteRow } from "./vote-results";
import { db } from "./studio/supabase";
import { Select } from "./ui/select";
import { confirmAction } from "./ui/confirm";
import { ColorField, Range, Toggle } from "./ui/controls";
import { tourSignal } from "./studio/tour/steps";

export type Entry = {
  id: string;
  photo?: string;
  headline: string;
  caption: string;
  byline: string;
  crop?: number;
  sample?: boolean;
  isMessage?: boolean;
};
export type Publication = { title: string; date: string; room?: string; proof?: boolean; editorToken?: string };
export type ComposerProps = {
  entries: Entry[];
  pub: Publication;
  cover?: Entry;
  votes?: VoteRow[];
  partners?: readonly string[];
  addition?: Entry;
  // The layout saved on the server, if any, and how to save a new one. Without them the layout lives only in the page.
  layout?: object | null;
  saveLayout?: (layout: object) => Promise<void>;
  // Opens Details, where the newspaper's name and date are set.
  editDetails?: () => void;
  // The photo that leads the online newspaper and the projector slideshow.
  lead?: { photos: Entry[]; current?: string; choose: (id: string | null) => void };
};

const formats = ["Classic broadsheet", "Wedding archive", "City desk", "Evening edition"];
const layouts = ["Lead story", "Columns", "Rows", "Photo grid"];
type Item = Omit<Entry, "photo"> & {
  hidePhoto?: boolean;
  size?: number;
  fit?: boolean;
  align?: "left" | "center" | "right";
  pan?: number;
};
type Page = { layout: string; section: string; items: Item[] };
// Every guest note is stored with this placeholder headline. In print, a note is its words and its byline.
const noteHeadline = "Guest message";
function item({ id, headline, caption, byline, crop, isMessage }: Entry): Item {
  return { id, headline: isMessage && headline === noteHeadline ? "" : headline, caption, byline, crop };
}
const messagesSection = "Messages for the couple";
// Notes are short (155 characters at most), so a page holds plenty of them.
const notesPerPage = 10;
// The automatic layout: photos three to a page, then the guests' notes together on their own pages.
function initial(entries: Entry[], pub: Publication, cover = false) {
  const pages: Page[] = [];
  const photos = entries.filter((entry) => !entry.isMessage);
  const notes = entries.filter((entry) => entry.isMessage);
  for (let i = 0; i < photos.length; i += 3)
    pages.push({
      layout: layouts[0],
      section: i || cover ? "Inside the wedding" : "Wedding day",
      items: photos.slice(i, i + 3).map(item),
    });
  for (let i = 0; i < notes.length; i += notesPerPage)
    pages.push({ layout: layouts[1], section: messagesSection, items: notes.slice(i, i + notesPerPage).map(item) });
  if (cover) pages.unshift({ layout: layouts[0], section: "Wedding day", items: [] });
  if (!pages.length) pages.push({ layout: layouts[0], section: "Wedding day", items: [] });
  return {
    title: pub.title,
    date: pub.date,
    format: formats[0],
    accent: "#850e19",
    mono: false,
    type: "Design default",
    pages,
    protectedCover: cover,
    seen: entries.map((entry) => entry.id),
  };
}
type Issue = ReturnType<typeof initial>;
function syncStories(issue: Issue, entries: Entry[], results: boolean) {
  const ids = new Set(entries.map((entry) => entry.id));
  const seen = new Set(issue.seen ?? issue.pages.flatMap((page) => page.items.map((item) => item.id)));
  const incoming = entries.filter((entry) => !seen.has(entry.id));
  const pages = issue.pages.map((page, index) =>
    index === 0
      ? { ...page, items: [] }
      : { ...page, items: page.items.filter((item) => item.id === "text" || ids.has(item.id)) },
  );
  // New photos join the last photo page and new notes the last messages page, each starting a new page when full.
  for (const entry of incoming) {
    const notes = !!entry.isMessage;
    const index = pages.findLastIndex((page, i) => i > 0 && (page.section === messagesSection) === notes);
    const last = pages[index];
    const full = notes ? notesPerPage : 3;
    if (!last || last.items.length >= full) {
      const page = notes
        ? { layout: layouts[1], section: messagesSection, items: [item(entry)] }
        : { layout: layouts[0], section: "Inside the wedding", items: [item(entry)] };
      // Photo pages go before the messages.
      const at = notes ? pages.length : pages.findIndex((p, i) => i > 0 && p.section === messagesSection);
      pages.splice(at < 0 ? pages.length : at, 0, page);
    } else last.items.push(item(entry));
  }
  if (results && pages.length === 1) pages.push({ layout: layouts[0], section: "Inside the wedding", items: [] });
  if (
    !incoming.length &&
    pages.length === issue.pages.length &&
    pages.every((page, index) => page.items.length === issue.pages[index].items.length)
  )
    return issue;
  return { ...issue, pages, seen: [...new Set([...seen, ...incoming.map((entry) => entry.id)])] };
}

// Stands in for the opening story on a rehearsal's sample cover, so the front page reads like a real one.
const sampleSummary =
  "Confetti filled the air as the newlyweds came back down the aisle, and the whole room cheered. Inside: the photos and notes their guests sent on the night.";

// The front page, laid out like the newspaper on the homepage: a headline, a short summary, and
// teasers for the stories and a guest note inside.
export function CoverSheet({
  cover,
  title,
  date,
  proof,
  alt = "",
  inside = [],
}: {
  cover: Entry;
  title: string;
  date: string;
  proof?: boolean;
  alt?: string;
  // Approved stories, for the "Inside" teasers.
  inside?: Entry[];
}) {
  const summary = cover.caption.trim() || (cover.sample ? sampleSummary : "");
  const teasers = inside.filter((entry) => !entry.isMessage && entry.headline.trim()).slice(0, 3);
  const note = inside.find((entry) => entry.isMessage && entry.caption.trim());
  return (
    <div className="sheet-holder">
      <article
        className={
          "sheet original-cover" + (proof ? " watermarked" : "") + (teasers.length || note ? " with-inside" : "")
        }
      >
        <header>
          <strong>{title}</strong>
          <div>
            <b>Wedding day</b>
            <span>{date}</span>
          </div>
        </header>
        {cover.photo && (
          <figure className="cover-figure">
            <img src={cover.photo} alt={alt} style={{ objectPosition: "50% " + (cover.crop ?? 50) + "%" }} />
            {cover.sample && <span className="sample-tag">Sample photo</span>}
          </figure>
        )}
        <h2>{cover.headline}</h2>
        {summary && <p className="cover-summary">{summary}</p>}
        {(teasers.length > 0 || note) && (
          <section className="cover-inside" aria-label="Inside this edition">
            {teasers.map((entry) => (
              <div key={entry.id}>
                <b>{entry.headline}</b>
                {entry.byline && <small>By {entry.byline}</small>}
              </div>
            ))}
            {note && (
              <blockquote>
                &ldquo;{note.caption.trim()}&rdquo;
                {note.byline && <small>{note.byline}</small>}
              </blockquote>
            )}
          </section>
        )}
        <footer>{proof ? "Rehearsal" : title}</footer>
      </article>
    </div>
  );
}
function Results({ votes, partners }: { votes: VoteRow[]; partners: readonly string[] }) {
  const right = votes.filter((row) => (row.first >= row.second ? partners[0] : partners[1]) === row.couple).length;
  return (
    <section className="press-results">
      <header>
        <small>The guests voted</small>
        <h3>Who is more likely to…</h3>
        <p>
          The guests agreed with the couple on {right} of {votes.length}
        </p>
      </header>
      <ol className={votes.length > 3 ? "two" : undefined}>
        {votes.map((row, index) => {
          const total = row.first + row.second;
          const share = Math.round((row.first / total) * 100);
          const lead = row.first === row.second ? -1 : row.first > row.second ? 0 : 1;
          const agreed = lead >= 0 && partners[lead] === row.couple;
          return (
            <li key={index}>
              <h4>…{row.prompt.replace(/^\s*(who('s| is) more likely to)?\s*/i, "")}</h4>
              <div className="vote-names">
                {[0, 1].map((side) => (
                  <span key={side} className={side === lead ? "won" : undefined}>
                    {partners[side]} <b>{side ? 100 - share : share}%</b>
                  </span>
                ))}
              </div>
              <div className="vote-bar" aria-hidden="true">
                <i style={{ width: share + "%" }} />
              </div>
              <p className={agreed ? "agreed" : undefined}>
                {agreed ? "✓ " : ""}The couple said <b>{row.couple}</b>
                {lead < 0 ? ", the guests were split" : agreed ? "" : ", the guests disagreed"}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
function Sheet({
  issue,
  page,
  n,
  entries,
  select,
  proof,
  votes,
  partners,
  drag,
  drop,
  selected,
  dragEnd,
}: {
  issue: Issue;
  page: Page;
  n: number;
  entries: Entry[];
  select?: (index: number) => void;
  proof?: boolean;
  votes?: VoteRow[];
  partners?: readonly string[];
  drag?: (index: number) => void;
  drop?: (index: number) => void;
  selected?: number;
  dragEnd?: () => void;
}) {
  const count = page.items.length;
  const layout = layouts.indexOf(page.layout);
  const lead = layout === 0 && count > 2;
  const cols = layout === 2 || count < 2 ? 1 : layout === 1 ? Math.min(3, count) : count > 4 ? 3 : 2;
  const rows = Math.ceil((count - Number(lead)) / cols) + Number(lead);
  // A page of text-only stories in columns flows like a letters page: each note only as tall as its words.
  const flow =
    layout === 1 &&
    count > 1 &&
    page.items.every((block) => block.hidePhoto || !entries.find((x) => x.id === block.id)?.photo);
  return (
    <div className="sheet-holder">
      <article
        className={"sheet style" + formats.indexOf(issue.format) + (proof ? " watermarked" : "")}
        style={{ "--spot": issue.accent } as CSSProperties}
      >
        <header>
          <strong
            style={{
              fontFamily:
                issue.type === "Blackletter"
                  ? "var(--mast)"
                  : issue.type === "Serif"
                    ? "var(--serif)"
                    : issue.type === "Sans serif"
                      ? "Instrument Sans Variable"
                      : undefined,
              fontSize: Math.min(10, 166 / Math.max(1, issue.title.length)) + "cqw",
            }}
          >
            {issue.title}
          </strong>
          <div>
            <b>{page.section}</b>
            <span>{issue.date}</span>
          </div>
        </header>
        <div
          onDragOver={(event) => {
            if (drop) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            drop?.(page.items.length);
          }}
          className={"story-grid layout" + layout + (flow ? " note-flow" : "")}
          style={flow ? { columnCount: count > 4 ? 3 : 2 } : {
            gridTemplateColumns: "repeat(" + cols + ",minmax(0,1fr))",
            gridTemplateRows: lead
              ? "1.35fr repeat(" + (rows - 1) + ", minmax(0,1fr))"
              : "repeat(" + Math.max(1, rows) + ",minmax(0,1fr))",
          }}
        >
          {!count && !votes?.length && <p>Choose a photo or add a story to start this page.</p>}
          {page.items.map((block, i) => {
            const photo = entries.find((x) => x.id === block.id)?.photo;
            const wide = (lead && i === 0) || ((count - Number(lead)) % cols === 1 && i === count - 1);
            return (
              <button
                key={i}
                type="button"
                tabIndex={select ? 0 : -1}
                draggable={!!drag}
                onDragEnd={dragEnd}
                aria-pressed={select ? i === selected : undefined}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", String(i));
                  drag?.(i);
                }}
                onDragOver={(e) => {
                  if (drop) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  drop?.(i);
                }}
                onClick={() => select?.(i)}
                style={{ gridColumn: wide && !flow ? "1/-1" : undefined, textAlign: block.align }}
                className={
                  flow
                    ? "note"
                    : (layout === 2 || (layout === 1 && count > 3) ? "side-copy " : "") + (count > 3 ? "dense" : "")
                }
              >
                {photo && !block.hidePhoto && (
                  <img
                    src={photo}
                    alt=""
                    style={{
                      objectFit: block.fit ? "contain" : "cover",
                      objectPosition: (block.pan ?? 50) + "% " + (block.crop ?? 50) + "%",
                      filter: issue.mono ? "grayscale(1)" : undefined,
                    }}
                  />
                )}
                <span>
                  {block.headline && block.headline !== noteHeadline && (
                    <strong style={block.size ? { fontSize: block.size + "cqw" } : undefined}>
                      {block.headline}
                    </strong>
                  )}
                  {block.caption && <em>{block.caption}</em>}
                  {block.byline && <small>{block.byline}</small>}
                </span>
              </button>
            );
          })}
        </div>
        {!!votes?.length && partners && <Results votes={votes} partners={partners} />}
        <footer>
          <span>{proof ? "Rehearsal" : issue.title}</span>
          <span>
            {n + 1} / {issue.pages.length}
          </span>
        </footer>
      </article>
    </div>
  );
}
function restore(saved: Partial<Issue>, pub: Publication, cover: boolean): Issue {
  const current = initial([], pub, cover);
  const pages = saved.pages ?? current.pages;
  return {
    ...current,
    ...saved,
    pages: cover && !saved.protectedCover ? [current.pages[0], ...pages] : pages,
    protectedCover: cover,
    seen: saved.seen ?? pages.flatMap((page) => page.items.map((item) => item.id)),
  };
}

export function Composer({ entries, pub, addition, cover, votes, partners, layout, saveLayout, editDetails, lead }: ComposerProps) {
  const [issue, update] = useState(() => {
    const saved = layout as Partial<Issue> | null | undefined;
    const start = saved?.pages?.length ? restore(saved, pub, !!cover) : initial(entries, pub, !!cover);
    return cover ? syncStories(start, entries, !!votes?.length) : start;
  });
  // Edits save themselves a moment after the last change.
  const [saving, setSaving] = useState<"" | "waiting" | "saving" | "saved" | "failed">("");
  const edited = useRef(false);
  const [n, go] = useState(0),
    [index, pick] = useState(0);
  const [status, say] = useState(""),
    [working, wait] = useState(false);
  const grabbed = useRef<{ page: number; index: number } | null>(null);
  const draggedEntry = useRef<Entry | null>(null);
  function clearDrag() {
    grabbed.current = null;
    draggedEntry.current = null;
  }
  // Layouts used to be kept only in this browser. Move one across the first time the editor opens.
  const legacyKey = pub.room ? "afterglow:pages:" + pub.room : "";
  useEffect(() => {
    if (!legacyKey || layout || !saveLayout) return;
    void get<Issue>(legacyKey)
      .then((saved) => {
        if (!saved?.pages?.length) return;
        const restored = restore(saved, pub, !!cover);
        update(cover ? syncStories(restored, entries, !!votes?.length) : restored);
        edited.current = true;
        setSaving("waiting");
      })
      .catch(() => {});
  }, [legacyKey]);
  const saver = useRef(saveLayout);
  saver.current = saveLayout;
  useEffect(() => {
    const saveLayout = saver.current;
    if (!saveLayout || !edited.current) return;
    setSaving("waiting");
    const timer = setTimeout(() => {
      edited.current = false;
      setSaving("saving");
      saveLayout(issue)
        .then(() => {
          setSaving((current) => (current === "saving" ? "saved" : current));
          if (legacyKey) void del(legacyKey).catch(() => {});
        })
        .catch(() => {
          edited.current = true;
          setSaving("failed");
        });
    }, 1200);
    return () => clearTimeout(timer);
  }, [issue]);
  useEffect(() => {
    if (cover) update((current) => syncStories(current, entries, !!votes?.length));
  }, [cover, entries, votes]);
  const lockedCover = !!cover && n === 0;
  const page = issue.pages[n] ?? issue.pages[0],
    block = page.items[index];
  function change(patch: Partial<Issue>) {
    edited.current = true;
    update({ ...issue, ...patch });
    say("");
    tourSignal("newspaper-edited");
  }
  function edit(patch: Partial<Page>) {
    change({ pages: issue.pages.map((p, i) => (i === n ? { ...page, ...patch } : p)) });
  }
  function revise(patch: Partial<Item>) {
    edit({ items: page.items.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  }
  function add(source: Entry) {
    if (lockedCover) {
      newPage([item(source)]);
      return;
    }
    if (page.items.length >= 6) {
      newPage([item(source)]);
      return;
    }
    edit({ items: [...page.items, item(source)] });
    pick(page.items.length);
  }
  useEffect(() => {
    if (addition) add(addition);
  }, [addition]);
  function visit(i: number) {
    go(i);
    pick(0);
  }
  function newPage(items: Item[] = []) {
    change({ pages: [...issue.pages, { section: "Inside the wedding", layout: layouts[0], items }] });
    visit(issue.pages.length);
  }
  function move<T>(array: T[], i: number, to: number) {
    const copy = [...array];
    copy.splice(to, 0, ...copy.splice(i, 1));
    return copy;
  }
  function drop(target: number, position?: number) {
    const origin = grabbed.current;
    const entry = draggedEntry.current;
    clearDrag();
    if ((!origin && !entry) || (cover && target === 0)) return;
    if (target !== origin?.page && issue.pages[target].items.length >= 6) {
      say("This page is full. Choose another page.");
      return;
    }
    const story = entry ? item(entry) : issue.pages[origin!.page]?.items[origin!.index];
    if (!story) return;
    const pages = issue.pages.map((page) => ({ ...page, items: [...page.items] }));
    if (origin) pages[origin.page].items.splice(origin.index, 1);
    const index = Math.min(position ?? pages[target].items.length, pages[target].items.length);
    pages[target].items.splice(index, 0, story);
    change({ pages });
    go(target);
    pick(index);
  }
  async function draft() {
    if (!pub.room) return;
    wait(true);
    say("Writing stories from approved captions...");
    try {
      const token = pub.editorToken ?? (await db?.auth.getSession())?.data.session?.access_token;
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ room: pub.room }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      const stories: Entry[] = result.stories;
      const pages = initial(stories, pub).pages;
      edited.current = true;
      update((current) => ({ ...current, pages: [...current.pages, ...pages] }));
      visit(issue.pages.length);
      tourSignal("newspaper-edited");
      say("Draft pages added. Check the names and details before printing.");
    } catch (error) {
      say(error instanceof Error ? error.message : "Could not draft stories. Try again.");
    } finally {
      wait(false);
    }
  }
  async function print() {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>(".print-run img"));
    try {
      await Promise.all(images.map((image) => image.decode()));
    } catch {
      say("A photo did not load. Check your connection or replace the photo.");
      return;
    }
    if (
      issue.pages.some(
        (p, i) => !p.items.length && !(cover && i === 0) && !(votes?.length && i === issue.pages.length - 1),
      )
    ) {
      say("Add a story to each page or remove empty pages before printing.");
      return;
    }
    if (
      pub.room &&
      issue.pages.some((p) => p.items.some((s) => s.id !== "text" && !entries.some((e) => e.id === s.id)))
    ) {
      say("A saved story is no longer approved. Remove it or replace it before printing.");
      return;
    }
    // A rehearsal proof can print sample content (it is watermarked). A live newspaper cannot.
    if (!pub.proof && issue.pages.some((p) => p.items.some((s) => entries.find((e) => e.id === s.id)?.sample))) {
      say("Remove the sample content from your pages, or turn off Sample content at the top of the studio, before printing.");
      return;
    }

    const sheets = document.querySelectorAll<HTMLElement>(
      ".print-run .story-grid button,.print-run .story-grid,.print-run .sheet",
    );
    for (const cell of sheets)
      if (cell.scrollHeight > cell.clientHeight + 2 || cell.scrollWidth > cell.clientWidth + 2) {
        say("Some text does not fit. Shorten the story or move it to another page.");
        return;
      }
    window.print();
  }
  // The newspaper's name and date are set once, in Details, and show here as they are there.
  const shown = { ...issue, title: pub.title, date: pub.date };
  const hasPhoto = !!block && entries.some((x) => x.id === block.id && x.photo);
  return (
    <div className="compose">
      <div className="press-tools">
        <div className="chips page-list" role="group" aria-label="Pages">
          {issue.pages.map((_, i) => (
            <button
              key={i}
              aria-pressed={n === i}
              onClick={() => visit(i)}
              onDragOver={(event) => {
                if (!cover || i > 0) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                drop(i);
              }}
            >
              {cover && i === 0 ? "Cover" : "Page " + (i + 1)}
            </button>
          ))}
          <button onClick={() => newPage()}>+ Page</button>
        </div>
        <h3 className="page-tools-title">{cover && n === 0 ? "Cover" : "Page " + (n + 1)}</h3>
        {lockedCover ? (
          <p className="cover-lock">
            This is the cover you made for your wedding. Choose an inside page to arrange photos and notes.
          </p>
        ) : (
          <>
            <div className="tool-line">
              <label>
                Page heading
                <input value={page.section} maxLength={40} onChange={(e) => edit({ section: e.target.value })} />
              </label>
              <label>
                Layout
                <Select value={page.layout} onChange={(e) => edit({ layout: e.target.value })}>
                  {layouts.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              </label>
            </div>
            {issue.pages.length > 1 && (
              <div className="actions">
                <button
                  className="btn secondary small"
                  disabled={n <= (cover ? 1 : 0)}
                  onClick={() => {
                    change({ pages: move(issue.pages, n, n - 1) });
                    go(n - 1);
                  }}
                >
                  Move page earlier
                </button>
                <button
                  className="btn secondary small"
                  disabled={n === issue.pages.length - 1}
                  onClick={() => {
                    change({ pages: move(issue.pages, n, n + 1) });
                    go(n + 1);
                  }}
                >
                  Move page later
                </button>
                <button
                  className="btn danger small"
                  onClick={async () => {
                    if (await confirmAction({ title: "Remove this page?", message: "Its stories come off the page. They stay in your photos and notes.", confirm: "Remove page" })) {
                      change({ pages: issue.pages.filter((_, i) => i !== n) });
                      visit(Math.max(0, n - 1));
                    }
                  }}
                >
                  Remove page
                </button>
              </div>
            )}
            <h3>Photos and notes</h3>
            <p>Click to add one to this page, or drag it onto the page or a page tab.</p>
            <div className="film page-film">
              {entries.map((e) => (
                <button
                  key={e.id}
                  title={e.headline}
                  onClick={() => add(e)}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", e.headline);
                    draggedEntry.current = e;
                  }}
                  onDragEnd={clearDrag}
                >
                  {e.photo ? <img src={e.photo} alt={e.headline} /> : e.caption}
                </button>
              ))}
            </div>
            <h3>{block ? "Edit story" : "Stories on this page"}</h3>
            <p>Click a story on the page to edit it. Drag stories on the page to move them.</p>
            <div className="chips">
              {page.items.map((s, i) => (
                <button
                  key={i}
                  aria-pressed={i === index}
                  onClick={() => pick(i)}
                  className="story-handle"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", String(i));
                    grabbed.current = { page: n, index: i };
                  }}
                  onDragEnd={clearDrag}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    drop(n, i);
                  }}
                >
                  {s.headline || "Story " + (i + 1)}
                </button>
              ))}
              <button onClick={() => add({ id: "text", headline: "New story", caption: "", byline: "" })}>
                + Text
              </button>
            </div>
            {block && (
              <div className="story-fields">
                <label>
                  Headline
                  <input
                    className="story-headline"
                    value={block.headline}
                    maxLength={80}
                    onChange={(e) => revise({ headline: e.target.value })}
                  />
                </label>
                <label>
                  Story
                  <textarea
                    rows={3}
                    maxLength={480}
                    value={block.caption}
                    onChange={(e) => revise({ caption: e.target.value })}
                  />
                </label>
                <div className="tool-line">
                  <label>
                    Byline
                    <input
                      value={block.byline}
                      maxLength={45}
                      onChange={(e) => revise({ byline: e.target.value })}
                    />
                  </label>
                  {hasPhoto && !block.hidePhoto && (
                    <label>
                      Crop
                      <Range min={0} max={100} value={block.crop ?? 50} onChange={(e) => revise({ crop: +e.target.value })} />
                    </label>
                  )}
                </div>
                <div className="actions">
                  <button
                    className="btn secondary small"
                    disabled={!index}
                    onClick={() => {
                      edit({ items: move(page.items, index, index - 1) });
                      pick(index - 1);
                    }}
                  >
                    Move up
                  </button>
                  <button
                    className="btn secondary small"
                    disabled={index === page.items.length - 1}
                    onClick={() => {
                      edit({ items: move(page.items, index, index + 1) });
                      pick(index + 1);
                    }}
                  >
                    Move down
                  </button>
                  {hasPhoto && (
                    <button className="btn secondary small" onClick={() => revise({ hidePhoto: !block.hidePhoto })}>
                      {block.hidePhoto ? "Show" : "Hide"} photo
                    </button>
                  )}
                  <button
                    className="btn danger small"
                    onClick={() => {
                      edit({ items: page.items.filter((_, i) => i !== index) });
                      pick(0);
                    }}
                  >
                    Remove story
                  </button>
                </div>
                <details className="fine-type">
                  <summary>More story options</summary>
                  <div className="tool-line">
                    <label>
                      Headline size
                      <Select value={block.size ?? 0} onChange={(e) => revise({ size: +e.target.value })}>
                        <option value={0}>Automatic</option>
                        <option value={3}>Small</option>
                        <option value={4.5}>Medium</option>
                        <option value={6}>Large</option>
                        <option value={8}>Extra large</option>
                      </Select>
                    </label>
                    <label>
                      Alignment
                      <Select
                        value={block.align ?? ""}
                        onChange={(e) => revise({ align: (e.target.value || undefined) as Item["align"] })}
                      >
                        <option value="">Automatic</option>
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </Select>
                    </label>
                  </div>
                  <label>
                    Photo
                    <Select
                      value={block.id}
                      onChange={(e) => revise({ id: e.target.value, hidePhoto: false, crop: 50 })}
                    >
                      <option value="text">Text only</option>
                      {entries
                        .filter((e) => e.photo)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.headline}
                          </option>
                        ))}
                    </Select>
                  </label>
                  {hasPhoto && (
                    <>
                      <label>
                        Horizontal crop
                        <Range min={0} max={100} value={block.pan ?? 50} onChange={(e) => revise({ pan: +e.target.value })} />
                      </label>
                      <label className="check">
                        <input type="checkbox" checked={!!block.fit} onChange={(e) => revise({ fit: e.target.checked })} />
                        Show the whole photo
                      </label>
                    </>
                  )}
                  {issue.pages.length > 1 && (
                    <label>
                      Move to page
                      <Select
                        value={n}
                        onChange={(e) => {
                          const next = +e.target.value;
                          change({
                            pages: issue.pages.map((p, i) =>
                              i === n
                                ? { ...p, items: p.items.filter((_, k) => k !== index) }
                                : i === next
                                  ? { ...p, items: [...p.items, block] }
                                  : p,
                            ),
                          });
                          go(next);
                          pick(issue.pages[next].items.length);
                        }}
                      >
                        {issue.pages.map((p, i) => (
                          <option
                            key={i}
                            disabled={(!!cover && i === 0) || (i !== n && p.items.length >= 6)}
                            value={i}
                          >
                            Page {i + 1}
                            {p.items.length >= 6 ? " (full)" : ""}
                          </option>
                        ))}
                      </Select>
                    </label>
                  )}
                </details>
              </div>
            )}
          </>
        )}
        <section className="paper-wide" aria-labelledby="paper-wide-title">
          <h3 id="paper-wide-title">Whole newspaper</h3>
          <details className="fine-type design-panel">
            <summary>
              Design <small>{issue.format}</small>
            </summary>
            <div className="design-fields">
              <p className="from-details">
                {[pub.title, pub.date].filter(Boolean).join(", ")}. The name and date come from Details.{" "}
                {editDetails && (
                  <button type="button" className="link" onClick={editDetails}>
                    Edit details
                  </button>
                )}
              </p>
              <div className="tool-line">
                <label>
                  Design
                  <Select value={issue.format} onChange={(e) => change({ format: e.target.value })}>
                    {formats.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </Select>
                </label>
                <label>
                  Title lettering
                  <Select value={issue.type} onChange={(e) => change({ type: e.target.value })}>
                    {["Design default", "Blackletter", "Serif", "Sans serif"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </Select>
                </label>
              </div>
              <ColorField label="Ink" value={issue.accent} onChange={(accent) => change({ accent })} />
              <Toggle checked={issue.mono} onChange={(mono) => change({ mono })} label="Black and white photos" />
            </div>
          </details>
          {lead && (
            <label className="lead-photo">
              Lead photo
              <Select value={lead.current ?? ""} onChange={(e) => lead.choose(e.target.value || null)}>
                <option value="">The newest photo</option>
                {lead.photos.map((photo) => (
                  <option key={photo.id} value={photo.id}>
                    {photo.headline}
                  </option>
                ))}
              </Select>
              <small>Comes first in the online newspaper and starts the projector slideshow.</small>
            </label>
          )}
          <div className="auto-layout">
            <div className="actions">
              <button
                className="btn secondary small"
                onClick={async () => {
                  if (
                    !(await confirmAction({
                      title: "Lay out every page again?",
                      message: "Your pages are rebuilt from the approved photos and notes. Your page edits will be lost.",
                      confirm: "Re-arrange pages",
                    }))
                  )
                    return;
                  edited.current = true;
                  update(initial(entries, pub, !!cover));
                  visit(0);
                  say("Pages re-arranged.");
                }}
              >
                Re-arrange automatically
              </button>
              {pub.room && (
                <button className="btn secondary small" disabled={working} onClick={draft}>
                  Draft new pages with AI
                </button>
              )}
            </div>
            {pub.room && (
              <p>AI drafts stories from up to 24 approved captions. Only the text goes to the AI provider. Photos stay private.</p>
            )}
          </div>
        </section>
      </div>
      <div className="desk-preview">
        <div className="tool-line">
          <span>
            Page {n + 1} of {issue.pages.length}
          </span>
          {saveLayout && (
            <small className="layout-saved" role="status">
              {saving === "waiting" || saving === "saving"
                ? "Saving…"
                : saving === "saved"
                  ? "Saved"
                  : saving === "failed"
                    ? "Not saved. Check your connection."
                    : ""}
            </small>
          )}
          <button className="btn small" onClick={print}>
            Print or save PDF
          </button>
        </div>
        <small className="print-tip">
          If your browser adds a date or web address to the pages, turn off Headers and footers in the print window.
        </small>
        {status && <p role="status">{status}</p>}
        {lockedCover && cover ? (
          <CoverSheet cover={cover} title={pub.title} date={pub.date} proof={pub.proof} inside={entries} />
        ) : (
          <Sheet
            drag={(i) => {
              grabbed.current = { page: n, index: i };
            }}
            drop={(i) => drop(n, i)}
            selected={index}
            dragEnd={clearDrag}
            votes={n === issue.pages.length - 1 ? votes : undefined}
            partners={partners}
            issue={shown}
            page={page}
            n={n}
            entries={entries}
            select={(i) => {
              pick(i);
              document.querySelector<HTMLInputElement>(".story-headline")?.focus();
            }}
            proof={pub.proof}
          />
        )}
        {!lockedCover && <small>Click a story to edit it, or drag it to another position.</small>}
      </div>
      <div className="print-run">
        {issue.pages.map((p, i) =>
          i === 0 && cover ? (
            <CoverSheet key={i} cover={cover} title={pub.title} date={pub.date} proof={pub.proof} inside={entries} />
          ) : (
            <Sheet
              key={i}
              page={p}
              n={i}
              issue={shown}
              entries={entries}
              proof={pub.proof}
              votes={i === issue.pages.length - 1 ? votes : undefined}
              partners={partners}
            />
          ),
        )}
      </div>
    </div>
  );
}
