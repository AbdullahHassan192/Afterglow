import Image from "next/image";
import { imagePath } from "../editions";
import { sampleEdition, sampleNames, samplePublication } from "../guest/shared";
import { SampleActions } from "../sample-actions";
import { SitePage } from "../site-chrome";

export const metadata = { title: "Sample editions | Guestpaper", description: "Read three sample wedding newspapers and edit your own A4 proof." };

export default function SampleEditions() {
  return (
    <SitePage active="/examples">
      <header className="site-intro">
        <h1>Sample editions</h1>
        <p>Browse three weddings, read their stories, or make one of these newspapers your own.</p>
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
              <SampleActions sample={sample} read />
            </article>
          );
        })}
      </div>
    </SitePage>
  );
}
