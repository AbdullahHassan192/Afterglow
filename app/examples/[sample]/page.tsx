import { notFound } from "next/navigation";
import { isSampleName, sampleEdition, sampleNames, samplePublication } from "../../guest/shared";
import { imagePath } from "../../editions";
import { Reader } from "../../publication/view";
import "../../publication/publication.css";

export function generateStaticParams() {
  return sampleNames.map((sample) => ({ sample }));
}
export default async function Example({ params }: { params: Promise<{ sample: string }> }) {
  const { sample } = await params;
  if (!isSampleName(sample)) notFound();
  const example = sampleEdition(sample);
  const stories = example.stories.map((story) => ({
    id: story.photo,
    photo: imagePath(story.photo),
    headline: story.headline,
    caption: story.caption,
    byline: story.by,
    crop: story.y,
  }));
  return (
    <Reader
      stories={stories}
      reconnecting={false}
      example={sample}
      edition={{
        names: example.couple,
        masthead: samplePublication(example.city),
        venue: example.city,
        date: example.date,
        screen_layout: "broadsheet",
        rotation_paused: false,
        mode: "Demo wedding",
        availability: "paused",
        joinToken: "",
        opening: null,
        stories,
        editorNote: "",
      }}
    />
  );
}
