import { type ScreenLayout, isUUID } from "./guest/shared";
import "./wall.css";
export function Gallery({
  stories,
  layout,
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
}) {
  const count = stories.length;
  const cols = count < 3 ? count : count <= 4 ? 2 : count <= 9 ? 3 : 4;
  return (
    <div
      className={"projection frame-" + layout + (count > 4 ? " many" : "")}
      style={{ gridTemplateColumns: "repeat(" + cols + ",minmax(0,1fr))", gridAutoRows: "minmax(0,1fr)" }}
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
              style={{ objectPosition: "50% " + (s.crop ?? 50) + "%" }}
            />
          )}
          <figcaption>
            <strong role="heading" aria-level={2}>
              {s.headline}
            </strong>
            {count === 1 && <p>{s.caption}</p>}
            {count <= 4 && s.byline && <small>{s.byline}</small>}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
