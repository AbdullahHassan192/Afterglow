import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { editions, imagePath, type Story } from "./editions";
import { downloadCover, loadType, paintCover } from "./cover";

type Props = { initial: { edition: number; story: number }; footer?: (edition: number) => ReactNode; rehearsal?: {
  publication: string; names: string; place: string; photo?: Blob; crop: number;
} };

export default function CoverStudio({ initial, footer, rehearsal }: Props) {
  const [index, setIndex] = useState(initial.edition);
  const wedding = editions[index];
  const [story, setStory] = useState(() => rehearsal
    ? { photo: "", y: rehearsal.crop, headline: "Just married", caption: "", by: "" }
    : wedding.stories[initial.story]);
  const [upload, setUpload] = useState<Blob | undefined>(rehearsal?.photo);
  const [image, setImage] = useState<HTMLImageElement>();
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!upload && !story.photo) return;
    const url = upload ? URL.createObjectURL(upload) : imagePath(story.photo);
    let active = true;
    const photo = new window.Image();
    photo.src = url;
    setError("");
    setImage(undefined);
    Promise.all([photo.decode(), loadType()]).then(() => {
      if (active) setImage(photo);
    }).catch(() => {
      if (active) setError("Couldn’t open this image. Try a JPEG or PNG instead.");
    });
    return () => {
      active = false;
      if (upload) URL.revokeObjectURL(url);
    };
  }, [upload, story.photo]);

  useEffect(() => {
    if (!canvas.current) return;
    paintCover(canvas.current, {
      ...story, headline: story.headline.trim() || "Your headline here",
      crop: story.y, photo: image,
      publication: rehearsal?.publication,
      names: rehearsal?.names || wedding.couple,
      place: rehearsal?.place || wedding.city + " · " + wedding.date,
    });
  }, [rehearsal, image, story, wedding]);

  function selectStory(next: Story) {
    setUpload(undefined);
    setError("");
    setStory(next);
  }

  function download() {
    if (canvas.current) downloadCover(canvas.current, "guestpaper.png", () => setError("We couldn't save the image. Try again."));
  }

  return <div className="studio">
    <div className="proof">
      <canvas ref={canvas} width={1080} height={1350} aria-label={story.headline + ". " + story.caption} />
    </div>
    <section className="fields">
      <h2 id="panel-title">{rehearsal ? "Make a guest cover" : "Your front page"}</h2>
      {rehearsal ? <p>Add a photo and headline to make a sample front page for {rehearsal.names}.</p> :
        <label>Sample wedding
          <select value={index} onChange={e => {
            const next = Number(e.target.value);
            setIndex(next);
            selectStory(editions[next].stories[0]);
          }}>
            {editions.map((event, i) => <option key={event.city} value={i}>{event.couple} · {event.city}</option>)}
          </select>
        </label>}
      <div className="photos flex items-center gap-3">
        {!rehearsal && wedding.stories.map(sample =>
          <button key={sample.photo} onClick={() => selectStory(sample)}
            aria-pressed={!upload && story.photo === sample.photo} aria-label={sample.headline}>
            <Image src={imagePath(sample.photo)} alt="" width={54} height={54} unoptimized />
          </button>)}
        <label className="upload link">Use my photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 15 * 1024 * 1024) return setError("Choose a photo smaller than 15 MB.");
          setUpload(file);
          setStory(old => rehearsal || upload ? { ...old, y: 50 } :
            { ...old, y: 50, headline: "", caption: "", by: "" });
        }} /></label>
      </div>
      <label className="crop">Crop position<input type="range" min={0} max={100} value={story.y} onChange={e => setStory({...story, y: Number(e.target.value)})} /></label>
      <label>Headline<input maxLength={72} value={story.headline} placeholder="What happened?" onChange={e => setStory({...story, headline:e.target.value})} /></label>
      <label>Caption<textarea maxLength={155} rows={3} value={story.caption} placeholder="Tell the story behind the photo" onChange={e => setStory({...story, caption:e.target.value})} /></label>
      <label>Byline<input maxLength={36} value={story.by} placeholder="Your name (optional)" onChange={e => setStory({...story, by:e.target.value})} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="btn red w-full" disabled={!image || !story.headline.trim()} onClick={download}>Save my front page ↓</button>
      <p className="hint">Free PNG · Your photo stays on this device.</p>
    </section>
    {footer?.(index)}
  </div>;
}
