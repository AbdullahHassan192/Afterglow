"use client";
import { useState, useEffect, type CSSProperties } from "react";
import { get, set, del } from "idb-keyval";
import { db } from "./studio/supabase";

export type Entry = {
  id: string;
  photo?: string;
  headline: string;
  caption: string;
  byline: string;
  crop?: number;
};
export type Publication = { title: string; date: string; room?: string; proof?: boolean; editorToken?:string };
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
function item({ id, headline, caption, byline, crop }: Entry): Item {
  return { id, headline, caption, byline, crop };
}
function initial(entries: Entry[], pub: Publication) {
  const pages: Page[] = [];
  for (let i = 0; i < entries.length; i += 3)
    pages.push({
      layout: layouts[0],
      section: i ? "Inside the wedding" : "Wedding edition",
      items: entries.slice(i, i + 3).map(item),
    });
  if (!pages.length) pages.push({ layout: layouts[0], section: "Wedding edition", items: [] });
  return {
    title: pub.title,
    date: pub.date,
    format: formats[0],
    accent: "#850e19",
    mono: false,
    type: "Design default",
    pages,
  };
}
type Issue = ReturnType<typeof initial>;
function Sheet({
  issue,
  page,
  n,
  entries,
  select,
  proof,
}: {
  issue: Issue;
  page: Page;
  n: number;
  entries: Entry[];
  select?: (index: number) => void;
  proof?: boolean;
}) {
  const count = page.items.length;
  const layout = layouts.indexOf(page.layout);
  const lead = layout === 0 && count > 2;
  const cols = layout === 2 || count < 2 ? 1 : layout === 1 ? Math.min(3, count) : count > 4 ? 3 : 2;
  const rows = Math.ceil((count - Number(lead)) / cols) + Number(lead);
  return (
    <div className="sheet-holder">
      <article
        className={"sheet style" + formats.indexOf(issue.format)}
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
          className={"story-grid layout" + layout}
          style={{
            gridTemplateColumns: "repeat(" + cols + ",minmax(0,1fr))",
            gridTemplateRows: lead
              ? "1.35fr repeat(" + (rows - 1) + ", minmax(0,1fr))"
              : "repeat(" + Math.max(1, rows) + ",minmax(0,1fr))",
          }}
        >
          {!count && <p>Choose a photo or add a story to start this page.</p>}
          {page.items.map((block, i) => {
            const photo = entries.find((x) => x.id === block.id)?.photo;
            const wide = (lead && i === 0) || ((count - Number(lead)) % cols === 1 && i === count - 1);
            return (
              <button
                key={i}
                type="button"
                tabIndex={select ? 0 : -1}
                onClick={() => select?.(i)}
                style={{ gridColumn: wide ? "1/-1" : undefined, textAlign: block.align }}
                className={
                  (layout === 2 || (layout === 1 && count > 3) ? "side-copy " : "") + (count > 3 ? "dense" : "")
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
                  {block.headline && (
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
        <footer>
          <span>{proof ? "Rehearsal proof" : issue.title}</span>
          <span>
            {n + 1} / {issue.pages.length}
          </span>
        </footer>
      </article>
    </div>
  );
}
export function Composer({ entries, pub, addition }: { entries: Entry[]; pub: Publication; addition?: Entry }) {
  const [issue, update] = useState(() =>
    initial(
      pub.room
        ? entries
        : entries.filter((e) => ["lahore", "dance", "courtyard", "chai", "note", "game"].includes(e.id)),
      pub,
    ),
  );
  const [n, go] = useState(0),
    [index, pick] = useState(0);
  const [status, say] = useState(""),
    [working, wait] = useState(false);
  const key = pub.room ? "guestpaper:pages:" + pub.room : "";
  useEffect(() => {
    if (key)
      void get<Issue>(key)
        .then((saved) => {
          if (saved?.pages?.length) update(saved);
        })
        .catch(() => say("Could not open your local draft."));
  }, [key]);
  const page = issue.pages[n],
    block = page.items[index];
  function change(patch: Partial<Issue>) {
    update({ ...issue, ...patch });
    say("");
  }
  function edit(patch: Partial<Page>) {
    change({ pages: issue.pages.map((p, i) => (i === n ? { ...page, ...patch } : p)) });
  }
  function revise(patch: Partial<Item>) {
    edit({ items: page.items.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  }
  function add(source: Entry) {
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
      update((current) => ({ ...current, pages: [...current.pages, ...pages] }));
      visit(issue.pages.length);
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
    if (issue.pages.some((p) => !p.items.length)) {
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
  return (
    <div className="compose">
      <div className="press-tools">
        <div className="tool-line">
          <label>
            Newspaper name
            <input value={issue.title} maxLength={55} onChange={(e) => change({ title: e.target.value })} />
          </label>
          <label>
            Date and place
            <input value={issue.date} maxLength={48} onChange={(e) => change({ date: e.target.value })} />
          </label>
        </div>
        <div className="tool-line design-tools">
          <label>
            Design
            <select value={issue.format} onChange={(e) => change({ format: e.target.value })}>
              {formats.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Ink
            <input type="color" value={issue.accent} onChange={(e) => change({ accent: e.target.value })} />
          </label>
          <label>
            <input type="checkbox" checked={issue.mono} onChange={(e) => change({ mono: e.target.checked })} />{" "}
            B&amp;W
          </label>
        </div>
        <details className="fine-type">
          <summary>Title lettering</summary>
          <label>
            Typeface
            <select value={issue.type} onChange={(e) => change({ type: e.target.value })}>
              {["Design default", "Blackletter", "Serif", "Sans serif"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </details>
        <div className="tool-line page-list">
          {issue.pages.map((_, i) => (
            <button key={i} aria-pressed={n === i} onClick={() => visit(i)}>
              Page {i + 1}
            </button>
          ))}
          <button onClick={() => newPage()}>+ Page</button>
        </div>
        <div className="tool-line">
          <label>
            Page heading
            <input value={page.section} maxLength={40} onChange={(e) => edit({ section: e.target.value })} />
          </label>
          <label>
            Layout
            <select value={page.layout} onChange={(e) => edit({ layout: e.target.value })}>
              {layouts.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        {issue.pages.length > 1 && (
          <div className="tool-line">
            <button
              disabled={!n}
              onClick={() => {
                change({ pages: move(issue.pages, n, n - 1) });
                go(n - 1);
              }}
            >
              Page earlier
            </button>
            <button
              disabled={n === issue.pages.length - 1}
              onClick={() => {
                change({ pages: move(issue.pages, n, n + 1) });
                go(n + 1);
              }}
            >
              Page later
            </button>
            <button
              onClick={() => {
                if (confirm("Remove this page and its stories?")) {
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
        <p>Choose one to add it. After six stories, a new page starts.</p>
        <div className="film page-film">
          {entries.map((e) => (
            <button key={e.id} title={e.headline} onClick={() => add(e)}>
              {e.photo ? <img src={e.photo} alt={e.headline} /> : e.caption}
            </button>
          ))}
        </div>
        <h3>Stories on page {n + 1}</h3>
        <div className="tool-line">
          {page.items.map((s, i) => (
            <button key={i} aria-pressed={i === index} onClick={() => pick(i)}>
              {i + 1}
            </button>
          ))}
          <button onClick={() => add({ id: "text", headline: "New story", caption: "", byline: "" })}>
            + Text
          </button>
        </div>
        {block && (
          <>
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
                <input value={block.byline} maxLength={45} onChange={(e) => revise({ byline: e.target.value })} />
              </label>
              {entries.some((x) => x.id === block.id && x.photo) && (
                <>
                  <label>
                    Crop
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={block.crop ?? 50}
                      onChange={(e) => revise({ crop: +e.target.value })}
                    />
                  </label>
                  <button onClick={() => revise({ hidePhoto: !block.hidePhoto })}>
                    {block.hidePhoto ? "Show" : "Hide"} photo
                  </button>
                </>
              )}
            </div>
            {issue.pages.length > 1 && (
              <label>
                Move story to
                <select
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
                    <option key={i} disabled={i !== n && p.items.length >= 6} value={i}>
                      Page {i + 1}
                      {p.items.length >= 6 ? " · Full" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="tool-line">
              <button
                disabled={!index}
                onClick={() => {
                  edit({ items: move(page.items, index, index - 1) });
                  pick(index - 1);
                }}
              >
                Move up
              </button>
              <button
                disabled={index === page.items.length - 1}
                onClick={() => {
                  edit({ items: move(page.items, index, index + 1) });
                  pick(index + 1);
                }}
              >
                Move down
              </button>
              <button
                onClick={() => {
                  edit({ items: page.items.filter((_, i) => i !== index) });
                  pick(0);
                }}
              >
                Remove story
              </button>
            </div>
          </>
        )}
        {block && (
          <details className="fine-type">
            <summary>Text and photo settings</summary>
            <div className="tool-line">
              <label>
                Headline size
                <select value={block.size ?? 0} onChange={(e) => revise({ size: +e.target.value })}>
                  <option value={0}>Automatic</option>
                  <option value={3}>Small</option>
                  <option value={4.5}>Medium</option>
                  <option value={6}>Large</option>
                  <option value={8}>Extra large</option>
                </select>
              </label>
              <label>
                Alignment
                <select
                  value={block.align ?? ""}
                  onChange={(e) => revise({ align: (e.target.value || undefined) as Item["align"] })}
                >
                  <option value="">Automatic</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
            {entries.some((e) => e.id === block.id && e.photo) && (
              <>
                <label>
                  Horizontal crop
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={block.pan ?? 50}
                    onChange={(e) => revise({ pan: +e.target.value })}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!block.fit}
                    onChange={(e) => revise({ fit: e.target.checked })}
                  />{" "}
                  Show the whole photo
                </label>
              </>
            )}
          </details>
        )}
        {block && (
          <label>
            Replace photo
            <select value={block.id} onChange={(e) => revise({ id: e.target.value, hidePhoto: false, crop: 50 })}>
              <option value="text">Text only</option>
              {entries
                .filter((e) => e.photo)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.headline}
                  </option>
                ))}
            </select>
          </label>
        )}
        {key && (
          <>
            <p>AI uses up to 24 approved captions. Guestpaper sends the text to the AI provider. Photos stay private.</p>
            <button className="link" disabled={working} onClick={draft}>
              Draft new pages with AI
            </button>
            <div className="tool-line">
              <button
                onClick={() => {
                  if (confirm("Discard this draft and start again?"))
                    void del(key).then(() => {
                      update(initial(entries, pub));
                      visit(0);
                      say("Draft cleared.");
                    });
                }}
              >
                Reset draft
              </button>
            </div>
          </>
        )}
      </div>
      <div className="desk-preview">
        <div className="tool-line">
          <span>
            Page {n + 1} of {issue.pages.length}
          </span>
          {key && (
            <button
              onClick={() =>
                set(key, issue)
                  .then(() => say("Draft saved in this browser."))
                  .catch(() => say("Could not save this draft."))
              }
            >
              Save on this device
            </button>
          )}
          <button onClick={print}>Print or save PDF</button>
        </div>
        {status && <p role="status">{status}</p>}
        <Sheet
          issue={issue}
          page={page}
          n={n}
          entries={entries}
          select={(i) => {
            pick(i);
            document.querySelector<HTMLInputElement>(".story-headline")?.focus();
          }}
          proof={pub.proof}
        />
        <small>Select a story on the page to edit it.</small>
      </div>
      <div className="print-run">
        {issue.pages.map((p, i) => (
          <Sheet key={i} page={p} n={i} issue={issue} entries={entries} proof={pub.proof} />
        ))}
      </div>
    </div>
  );
}
