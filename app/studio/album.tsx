"use client";

import { useState } from "react";
import { samplesVisible, type GuestRoom, type Inbox } from "../guest/shared";
import { roomTallies } from "../vote-results";

export function Album({
  room,
  stories,
  partners,
}: {
  room: Pick<GuestRoom, "questions" | "tallies" | "sample_tallies" | "show_samples" | "capacity">;
  stories: Inbox["stories"];
  partners: readonly string[];
}) {
  const [tab, open] = useState("Photos"),
    [id, select] = useState("");
  const photos = stories.filter((s) => !s.isMessage && s.photo);
  const notes = stories.filter((s) => s.isMessage);
  const current = photos.find((x) => x.id === id) ?? photos[0];
  const tallies = roomTallies(room, samplesVisible(room));
  const counts = { Photos: photos.length, Notes: notes.length, Games: room.questions?.length ?? 0 };
  return (
    <section className="album">
      <h3>Private collection</h3>
      <p>Only you and your moderator can see photos and notes that you haven't approved.</p>
      <div className="inbox-filters">
        {Object.entries(counts).map(([key, count]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => open(key)}>
            {key} <span>{count}</span>
          </button>
        ))}
      </div>
      {tab === "Photos" &&
        (current ? (
          <div className="album-grid">
            <div>
              {photos.map((s) => (
                <button key={s.id} aria-pressed={current.id === s.id} onClick={() => select(s.id)}>
                  <img loading="lazy" alt={s.headline} src={s.photo} />
                </button>
              ))}
            </div>
            <figure>
              <img src={current.photo} alt={current.headline} />
              <figcaption>
                <small>
                  {current.status === "approved" ? "Published" : current.status}
                  {current.sample && <span className="sample-tag">Sample</span>}
                </small>
                <h3>{current.headline}</h3>
                <p>{current.caption}</p>
                {current.byline}
              </figcaption>
            </figure>
          </div>
        ) : (
          <p>Guest photos will appear here.</p>
        ))}
      {tab === "Notes" &&
        (notes.length ? (
          notes.map((s) => (
            <blockquote key={s.id}>
              {s.caption}
              <small>
                {s.byline || "Guest"} · {s.status}
                {s.sample && <span className="sample-tag">Sample</span>}
              </small>
            </blockquote>
          ))
        ) : (
          <p>Guest notes will appear here.</p>
        ))}
      {tab === "Games" &&
        (room.questions?.length ? (
          room.questions.map((q) => {
            const votes = tallies[q.id] ?? [0, 0];
            return (
              <blockquote key={q.id}>
                Who is more likely to {q.prompt}
                <small>
                  {partners[0]} got {votes[0]} votes. {partners[1]} got {votes[1]}. You chose{" "}
                  {partners[q.answer === "first" ? 0 : 1]}.
                </small>
              </blockquote>
            );
          })
        ) : (
          <p>Set up a game under Invitations &amp; games.</p>
        ))}
    </section>
  );
}
