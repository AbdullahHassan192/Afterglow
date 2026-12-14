import Image from "next/image";
import Link from "next/link";
import { imagePath } from "../editions";
import { sampleEdition, sampleNames, samplePublication } from "../guest/shared";
import { demoHref, SitePage } from "../site-chrome";

export const metadata = { title: "Examples | Guestpaper", description: "Read three sample wedding newspapers made from guests' photos and notes." };

export default function SampleEditions() {
  return (
    <SitePage active="/examples">
      <header className="site-intro">
        <h1>Examples</h1>
        <p>Read three wedding newspapers made from guests' photos and notes. <Link className="link" href={demoHref}>Try the demo</Link> to make one with your own names.</p>
      </header>
      <div className="sample-editions">
        {sampleNames.map((sample) => {
          const { city, couple, stories } = sampleEdition(sample);
          const lead = stories[0];
          return (
            <article key={sample}>
              <figure className="edition-cover">
                <figcaption>{samplePublication(city)}</figcaption>
                <Image src={imagePath(lead.photo)} alt={lead.headline} width={480} height={320} unoptimized
                  style={{ objectPosition: `center ${lead.y}%` }} />
                <p>{lead.headline}</p>
              </figure>
              <div className="edition-description">
                <h2>{couple}</h2>
                <p>{city}</p>
              </div>
              <div className="site-actions">
                <Link className="link" href={`/examples/${sample}`}>Read online</Link>
              </div>
            </article>
          );
        })}
      </div>
    </SitePage>
  );
}
