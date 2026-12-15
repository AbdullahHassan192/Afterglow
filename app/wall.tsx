"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ScreenLayout, isUUID } from "./guest/shared";
import type { ProjectorAppearance } from "./guest/presentation";
import "./wall.css";
export function Gallery({
  stories,
  layout,
  appearance,
}: {
  stories: {
    id: string;
    headline: string;
    caption: string;
    photo?: string | null;
    byline: string;
    crop?: number;
  }[];
  layout: ScreenLayout;
  appearance?: ProjectorAppearance;
}) {
  if (!appearance && layout === "broadsheet" && stories.length > 1) return <Broadsheet stories={stories} />;
  const count = stories.length;
  const cols = appearance
    ? Math.max(1, Math.min(count, appearance.columns))
    : count < 3
      ? count
      : count <= 4
        ? 2
        : count <= 9
          ? 3
          : 4;
  return (
    <div
      className={
        "projection " +
        (appearance ? "custom-frame text-" + appearance.text : "frame-" + layout) +
        (count > 4 ? " many" : "")
      }
      style={
        {
          gridTemplateColumns: "repeat(" + cols + ",minmax(0,1fr))",
          gridAutoRows: "minmax(0,1fr)",
          ...(appearance
            ? {
                gap: appearance.gap,
                background: appearance.background,
                color: appearance.ink,
                "--screen-text": appearance.textSize / 100,
              }
            : {}),
        } as React.CSSProperties
      }
    >
      {stories.map((s, i) => (
        <figure
          id={"story-" + s.id}
          key={s.id}
          style={{
            gridColumn: i === count - 1 && count % cols ? "span " + (cols - (count % cols) + 1) : undefined,
          }}
        >
          {/* Full-bleed frames show the whole photo over a blurred copy, so portrait faces aren't cut. */}
          {s.photo && !appearance && (layout === "gallery" || layout === "cinema") && (
            <img className="projection-backdrop" src={s.photo} alt="" aria-hidden="true" />
          )}
          {s.photo && (
            <img
              data-guest-story={isUUID(s.id) ? s.id : undefined}
              src={s.photo}
              alt={s.headline}
              style={{ objectFit: appearance?.fit, objectPosition: "50% " + (s.crop ?? 50) + "%" }}
            />
          )}
          <figcaption>
            <strong role="heading" aria-level={2}>
              {s.headline}
            </strong>
            {(appearance ? appearance.captions : count === 1) && s.caption && <p>{s.caption}</p>}
            {(appearance ? appearance.bylines : count <= 4) && s.byline && <small>{s.byline}</small>}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

type WallStory = { id: string; headline: string; caption: string; photo?: string | null; byline: string; crop?: number };
type Placed = { story: WallStory; width: number };
type Row = { items: Placed[]; photo: number; caption: number };

// Photo shapes survive between slides so a returning photo lays out without a reflow.
const ratios = new Map<string, number>();
const noteRatio = 1.25;

function ratioOf(story: WallStory) {
  return story.photo ? ratios.get(story.photo) : noteRatio;
}

/** Every contiguous way to split n items into k rows. */
function* splits(n: number, k: number, start = 0): Generator<number[]> {
  if (k === 1) {
    yield [n - start];
    return;
  }
  for (let size = 1; size <= n - start - (k - 1); size++) {
    for (const rest of splits(n, k - 1, start + size)) yield [size, ...rest];
  }
}

function arrange(stories: WallStory[], width: number, height: number) {
  const shapes = stories.map((story) => ratioOf(story) ?? 1.5);
  const columnGap = width * 0.022;
  const rowGap = height * 0.035;
  let best: { rows: Row[]; font: number; score: number } | undefined;
  for (let k = 1; k <= Math.min(stories.length, 4); k++) {
    const font = Math.min(width * 0.024, height * 0.05) * [1, 0.8, 0.66, 0.58][k - 1];
    const byline = font * 0.62 * 1.5;
    for (const sizes of splits(stories.length, k)) {
      let index = 0;
      const groups = sizes.map((size) => {
        const items = stories.slice(index, index + size).map((story, i) => ({ story, shape: shapes[index + i] }));
        index += size;
        return items;
      });
      const natural = groups.map(
        (group) => (width - columnGap * (group.length - 1)) / group.reduce((sum, item) => sum + item.shape, 0),
      );
      const captionFor = (group: (typeof groups)[number], photo: number) => {
        const lines = Math.max(
          ...group.map(({ story, shape }) =>
            story.photo ? Math.min(2, Math.ceil((story.headline.length * font * 0.48) / Math.max(1, photo * shape))) : 0,
          ),
        );
        const names = group.some(({ story }) => story.photo && story.byline) ? byline : 0;
        return lines ? lines * font * 1.12 + names + font * 0.45 : 0;
      };
      const tallest = natural.map((h) => Math.min(h, height * 0.92));
      let photos = tallest;
      for (let pass = 0; pass < 3; pass++) {
        const captions = groups.map((group, i) => captionFor(group, photos[i]));
        const room = height - captions.reduce((a, b) => a + b, 0) - rowGap * (k - 1);
        const scale = Math.min(1, room / tallest.reduce((a, b) => a + b, 0));
        photos = tallest.map((h) => h * scale);
      }
      // When a row is height-bound, widen photos by up to 20% (a light crop) to close side gaps.
      const stretch = groups.map((group, i) =>
        Math.max(1, Math.min(1.2, (width - columnGap * (group.length - 1)) / (photos[i] * group.reduce((a, b) => a + b.shape, 0)))),
      );
      const captions = groups.map((group, i) => captionFor(group, photos[i]));
      const total = photos.reduce((a, b) => a + b, 0) + captions.reduce((a, b) => a + b, 0) + rowGap * (k - 1);
      if (total > height * 1.01 || photos.some((h) => h <= 0)) continue;
      const areas = groups.flatMap((group, i) => group.map((item) => photos[i] * photos[i] * item.shape * stretch[i]));
      const area = areas.reduce((a, b) => a + b, 0);
      const balance = Math.min(...areas) / Math.max(...areas);
      const score = area * Math.pow(balance, 0.18);
      if (!best || score > best.score)
        best = {
          score,
          font,
          rows: groups.map((group, i) => ({
            photo: photos[i],
            caption: captions[i],
            items: group.map(({ story, shape }) => ({ story, width: photos[i] * shape * stretch[i] })),
          })),
        };
    }
  }
  return best && { ...best, columnGap, rowGap };
}

function Broadsheet({ stories }: { stories: WallStory[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>();
  const [, refresh] = useState(0);
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = () => setSize([node.clientWidth, node.clientHeight]);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const missing = stories.filter((story) => story.photo && !ratios.has(story.photo));
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    let active = true;
    setWaited(false);
    const timer = setTimeout(() => active && setWaited(true), 1500);
    for (const story of missing) {
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth && image.naturalHeight) ratios.set(story.photo!, image.naturalWidth / image.naturalHeight);
        if (active) refresh((n) => n + 1);
      };
      image.src = story.photo!;
    }
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing.map((story) => story.photo).join("|")]);
  const ready = !missing.length || waited;
  const pad = size ? Math.round(Math.min(size[0], size[1]) * 0.03) : 0;
  const plan =
    size && size[0] > 0 && size[1] > 0 && ready ? arrange(stories, size[0] - pad * 2, size[1] - pad * 2) : undefined;
  return (
    <div ref={frame} className="projection bs" style={plan ? ({ "--bs-font": plan.font + "px", gap: plan.rowGap, padding: pad } as React.CSSProperties) : undefined}>
      {plan?.rows.map((row, r) => (
        <div className="bs-row" key={r} style={{ gap: plan.columnGap }}>
          {row.items.map(({ story, width }) => (
            <figure id={"story-" + story.id} key={story.id} style={{ width }}>
              {story.photo ? (
                <>
                  <img
                    data-guest-story={isUUID(story.id) ? story.id : undefined}
                    src={story.photo}
                    alt={story.headline}
                    style={{ height: row.photo, objectPosition: "50% " + (story.crop ?? 50) + "%" }}
                  />
                  {row.caption > 0 && (
                    <figcaption style={{ height: row.caption }}>
                      <strong role="heading" aria-level={2}>
                        {story.headline}
                      </strong>
                      {story.byline && <small>{story.byline}</small>}
                    </figcaption>
                  )}
                </>
              ) : (
                <blockquote className="bs-note" style={{ height: row.photo + row.caption }}>
                  <p>{story.caption || story.headline}</p>
                  {story.byline && <small>{story.byline}</small>}
                </blockquote>
              )}
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
