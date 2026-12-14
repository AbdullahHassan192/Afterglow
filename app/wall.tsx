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
