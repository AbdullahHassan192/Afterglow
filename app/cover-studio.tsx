import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { editions, imagePath, type Story } from "./editions";
import { loadType, paintCover } from "./cover";

type Props = { initial: { edition: number; story: number }; custom: boolean };

export default function CoverStudio({ initial, custom }: Props) {
  const [index, setIndex] = useState(initial.edition);
  const wedding = editions[index];
  const [story, setStory] = useState(() => custom
    ? { ...wedding.stories[0], headline: "Just married", caption: "", by: "" }
    : wedding.stories[initial.story]);
  const [upload, setUpload] = useState<File>();
  const [names, setNames] = useState("");
  const [place, setPlace] = useState("");
  const [image, setImage] = useState<HTMLImageElement>();
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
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
    if (!image || !canvas.current) return;
    paintCover(canvas.current, {
      ...story, headline: story.headline.trim() || "Your headline here",
      crop: story.y, photo: image,
      names: custom ? names.trim() || "Our wedding" : wedding.couple,
      place: custom ? place.trim() || "Special edition" : wedding.city + " · " + wedding.date,
    });
  }, [custom, image, names, place, story, wedding]);

  function selectStory(next: Story) {
    setUpload(undefined);
    setError("");
    setStory(old => custom ? { ...old, photo: next.photo, y: next.y } : next);
  }

  function download() {
    canvas.current?.toBlob(blob => {
      if (!blob) return setError("Couldn’t save the image. Try again.");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "guestpaper.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }, "image/png");
  }

  return <div className="studio">
    <div className="proof">
      <canvas ref={canvas} width={1080} height={1350} aria-label={story.headline + ". " + story.caption} />
    </div>
    <section className="fields">
      <h2 id="panel-title">{custom ? "Create your paper" : "Your front page"}</h2>
      {custom ? <>
        <label>Couple’s names<input value={names} maxLength={36} placeholder="Your names" onChange={e => setNames(e.target.value)} /></label>
        <label>Place and date<input value={place} maxLength={38} placeholder="City and wedding date" onChange={e => setPlace(e.target.value)} /></label>
      </> :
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
        {(custom ? editions.map(e => e.stories[0]) : wedding.stories).map(sample =>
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
          setStory(old => custom || upload ? { ...old, y: 50 } :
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
  </div>;
}
