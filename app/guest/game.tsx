"use client";
import { useState } from "react";
import { newId, type GuestPage } from "./shared";

export function GuestGame({ game, token }: { game: NonNullable<GuestPage["game"]>; token: string }) {
  const [votes, record] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false),
    [error, report] = useState("");
  async function vote(question: string, choice: string) {
    wait(true);
    report("");
    try {
      const key = "afterglow:voter:" + token;
      const voter = localStorage.getItem(key) || newId();
      localStorage.setItem(key, voter);
      const result = await fetch("/api/join/" + token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, choice, voter }),
      });
      if (!result.ok) throw new Error();
      record({ ...votes, [question]: choice });
    } catch {
      report("Could not record your vote. Reload the page and try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="guest-game" aria-labelledby="guest-game-title">
      <h2 id="guest-game-title">Who is more likely to…</h2>
      {game.questions.map((q) => (
        <fieldset key={q.id} disabled={busy} className="ballot">
          <legend>{q.prompt}</legend>
          {game.partners.map((name, i) => {
            const choice = i ? "second" : "first";
            return (
              <button key={i} aria-pressed={votes[q.id] === choice} onClick={() => vote(q.id, choice)}>
                {name}
              </button>
            );
          })}
          {votes[q.id] && <p role="status">Vote sent. You can change your answer.</p>}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
