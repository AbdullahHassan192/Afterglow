import Image from "next/image";
import { useState } from "react";
import { imagePath, type Story } from "./editions";
import { samplePublication } from "./guest/shared";
import { designs } from "./keepsake/design";

export type SampleSubmission = { story: Story; caption: string };

export function SampleNewspaper({ wedding, submission }: {
  wedding: { city: string; couple: string; date: string; stories: Story[] };
  submission?: SampleSubmission;
}) {
  const [design, setDesign] = useState<"classic" | "garden">("classic");
  const lead = submission?.story ?? wedding.stories[0];
  const second = wedding.stories.find((story) => story !== lead)!;
  const caption = submission ? submission.caption : lead.caption;
  const theme = designs[design];

  return (
    <div className="sample-newspaper">
      <article className={"sample-print " + design} aria-label="Sample newspaper cover"
        style={{ background: theme.paper, color: theme.ink, borderColor: theme.accent }}>
        <p className="sample-print-mast">{samplePublication(wedding.city)}</p>
        <p className="sample-print-date">{wedding.couple}<span>{wedding.date}</span></p>
        <Image src={lead.photo.startsWith("blob:")?lead.photo:imagePath(lead.photo)} alt={lead.headline} width={560} height={320} unoptimized
          style={{ objectPosition: "center " + lead.y + "%" }} />
        <p className="sample-print-lead">{lead.headline}</p>
        {caption && caption !== lead.headline && <p>{caption}</p>}
        <div className="sample-print-brief">
          <Image src={imagePath(second.photo)} alt="" width={100} height={70} unoptimized />
          <div><strong>{second.headline}</strong><p>{second.caption}</p></div>
        </div>
      </article>
      <div className="sample-print-options" role="group" aria-label="Sample newspaper design">
        {(["classic", "garden"] as const).map((option) => (
          <button key={option} type="button" aria-pressed={design === option} onClick={() => setDesign(option)}>
            {designs[option].name}
          </button>
        ))}
      </div>
    </div>
  );
}
