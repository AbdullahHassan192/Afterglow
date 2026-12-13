"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useLayoutEffect, useRef, useState } from "react";
import { track, useAnalyticsView } from "./analytics/browser";
import { imagePath, type Story } from "./editions";
import { newId, sampleEdition } from "./guest/shared";
import { SampleNewspaper, type SampleSubmission } from "./home-newspaper";

export const liveDemoSample = "lahore";
export const liveDemoWedding = sampleEdition(liveDemoSample);
export const liveDemoPaper = "/api/sample/" + liveDemoSample;

const [opening, dance, courtyard, dessert] = liveDemoWedding.stories;
const samplePhotos = [dance, courtyard];
const Keepsake = dynamic(() => import("./keepsake/preview"), { ssr: false });
const photoDescriptions: Record<string, string> = {
  lahore: "Meher and Ali under a shower of petals",
  dance: "Grandma and the best man on the dance floor",
  courtyard: "Wedding guests in the courtyard under string lights",
  chai: "Guests sharing tea and sweets",
};

function SamplePhoto({ story, decorative = false }: { story: Story; decorative?: boolean }) {
  return (
    <Image
      src={imagePath(story.photo)}
      alt={decorative ? "" : photoDescriptions[story.photo]}
      fill
      unoptimized
      loading="eager"
      style={{ objectPosition: "center " + story.y + "%" }}
    />
  );
}

export function SampleWall({ submission }: { submission?: SampleSubmission }) {
  const photos = [
    ...(submission ? [submission] : []),
    { story: opening, caption: opening.headline },
    { story: dessert, caption: dessert.headline },
  ];
  return (
    <section
      className="sample-wall"
      aria-label={submission ? "Venue screen" : "Venue screen preview"}
    >
      <header className="wall-header">
        <span>{liveDemoWedding.couple}</span>
        <span className="wall-label">Venue screen</span>
      </header>
      <div className={submission ? "wall-photos with-submission" : "wall-photos"}>
        {photos.map(({ story, caption }) => (
          <figure key={story.photo}>
            <div className="wall-photo">
              <SamplePhoto story={story} />
            </div>
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        ))}
      </div>
    </section>
  );
}

type Attempt = { id: string; startedAt: number };

export function startLiveDemo(): Attempt {
  return { id: newId(), startedAt: performance.now() };
}

export function LiveDemo({ attempt: firstAttempt, onOpenPaper }: {
  attempt: Attempt;
  onOpenPaper: () => void;
}) {
  const [attempt, setAttempt] = useState(firstAttempt);
  const [story, setStory] = useState(dance);
  const [caption, setCaption] = useState(dance.headline);
  const [stage, setStage] = useState<"share" | "review" | "screen" | "paper">("share");

  const heading = useRef<HTMLHeadingElement>(null);
  const step = useRef({ stage, attempt });
  useLayoutEffect(() => {
    if (step.current.stage === stage && step.current.attempt === attempt) return;
    step.current = { stage, attempt };
    heading.current?.focus();
  }, [stage, attempt]);

  const analytics = {
    actor_role: "visitor",
    mode: "solo_demo",
    entry_source: "demo",
    attempt_id: attempt.id,
    onboarding_version: "live_wall_v1",
    sample_id: liveDemoSample,
  } as const;
  useAnalyticsView("solo_demo_started", { ...analytics, surface: "guest_compose" }, attempt.id);

  function advance() {
    const duration_ms = Math.round(performance.now() - attempt.startedAt);
    if (stage === "share") {
      setCaption(caption.trim());
      setStage("review");
      track("demo_story_sent", { ...analytics, surface: "guest_compose", duration_ms }, { once: attempt.id });
    } else if (stage === "review") {
      setStage("screen");
      track("demo_story_published", { ...analytics, surface: "screen", duration_ms }, { once: attempt.id });
    }
  }

  function restart() {
    setAttempt(startLiveDemo());
    setStory(dance);
    setCaption(dance.headline);
    setStage("share");
  }

  return (
    <div className="live-demo">
      {stage === "share" && (
        <>
          <h2 ref={heading} tabIndex={-1}>Share a photo</h2>
          <p>Try it as a guest at {liveDemoWedding.couple}’s wedding.</p>
          <form onSubmit={(event) => {
            event.preventDefault();
            advance();
          }}>
            <fieldset className="demo-photos">
              <legend>Choose a sample photo</legend>
              {samplePhotos.map((photo) => (
                <label key={photo.photo}>
                  <input
                    type="radio"
                    name="demo-photo"
                    checked={story === photo}
                    onChange={() => {
                      setStory(photo);
                      if (caption === story.headline) setCaption(photo.headline);
                    }}
                  />
                  <span className="demo-photo">
                    <SamplePhoto story={photo} decorative />
                  </span>
                  <span>{photo.headline}</span>
                </label>
              ))}
            </fieldset>
            <label className="demo-caption">
              <span>Caption <small>(optional)</small></span>
              <input value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={110} />
            </label>
            <button className="btn live-primary" type="submit">Send for review</button>
          </form>
        </>
      )}
      {stage === "review" && (
        <>
          <h2 ref={heading} tabIndex={-1}>Sent for review</h2>
          <p>You’re the host now. Approve the guest’s photo to show it on screen.</p>
          <figure className="demo-review">
            <div className="demo-photo">
              <SamplePhoto story={story} />
            </div>
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
          <button className="btn live-primary" onClick={advance}>Show on screen</button>
        </>
      )}
      {stage === "screen" && (
        <>
          <h2 ref={heading} tabIndex={-1}>Your photo is on screen</h2>
          <SampleWall submission={{ story, caption }} />
          <div className="demo-actions">
            <button className="btn live-primary" onClick={() => setStage("paper")}>See it in the newspaper</button>
            <button className="link" onClick={restart}>Try another photo</button>
          </div>
        </>
      )}
      {stage === "paper" && (
        <>
          <h2 ref={heading} tabIndex={-1}>Your photo in the newspaper</h2>
          <p>Try a different design. The couple can also download every photo saved from their wedding.</p>
          <SampleNewspaper wedding={liveDemoWedding} submission={{ story, caption }} />
          <div className="demo-actions">
            <Keepsake sample={liveDemoSample} samplePhoto={{ id: story.photo, caption }} trigger="Make a sample newspaper" />
            <a className="link" href={liveDemoPaper} target="_blank" rel="noreferrer" onClick={onOpenPaper}>Open the sample PDF</a>
            <button className="link" onClick={restart}>Try another photo</button>
          </div>
        </>
      )}
    </div>
  );
}
