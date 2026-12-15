"use client";
import { useState } from "react";
import { newId, samplesVisible, type GuestRoom, type Question } from "../guest/shared";
import { roomTallies } from "../vote-results";
import { db } from "./supabase";

export function HostGame({
  room,
  partners,
  refresh,
  saveQuestions,
}: {
  room: Pick<GuestRoom, "id" | "questions" | "tallies" | "sample_tallies" | "show_samples" | "capacity">;
  partners: readonly string[];
  refresh: () => Promise<void>;
  saveQuestions?: (questions:Question[]) => Promise<void>;
}) {
  // With no game yet, start with one empty question so the couple writes their own.
  const blank = (): Question => ({ id: newId(), prompt: "", answer: "first" });
  const [questions, edit] = useState<Question[]>(room.questions?.length ? room.questions : [blank()]);
  const tallies = roomTallies(room, samplesVisible(room));
  const [status, say] = useState(""),
    [busy, wait] = useState(false);
  function change(index: number, patch: Partial<Question>) {
    edit(questions.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    say("");
  }
  async function save() {
    const written = questions.filter((q) => q.prompt.trim());
    wait(true);
    try {
      if (saveQuestions) await saveQuestions(written);
      else {
        const { error } = await db!.rpc("configure_reception", { p_room: room.id, p_questions: written });
        if (error) throw error;
      }
      await refresh();
      say(written.length ? "Game saved. Guests can play on the guest page." : "Game removed.");
    } catch {
      say("Could not save the game. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="game-setup">
      <h3>Who is more likely to...</h3>
      <p>Add up to six questions. Choose your own answers and compare them with your guests&rsquo; votes here.</p>
      {questions.map((q, i) => {
        const tally = tallies[q.id] ?? [0, 0];
        const votes = tally[0] + tally[1];
        return (
          <fieldset className="ballot host-ballot" key={i} disabled={busy}>
            <div className="host-ballot-head">
              <label htmlFor={"question-" + i}>Question {i + 1}</label>
              <button className="link" type="button" onClick={() => edit(questions.filter((_, k) => i !== k))}>
                Remove question
              </button>
            </div>
            <input
              id={"question-" + i}
              maxLength={100}
              value={q.prompt}
              placeholder="cry during the vows?"
              onChange={(e) => change(i, { prompt: e.target.value, id: newId() })}
            />
            {/* Your answer is a choice; the guests' votes are results, shown apart so neither reads as the other. */}
            <div className="host-answer" role="group" aria-label={"Your answer to question " + (i + 1)}>
              <span>Your answer</span>
              {partners.map((name, j) => {
                const chosen = q.answer === (j ? "second" : "first");
                return (
                  <button
                    key={j}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => change(i, { answer: j ? "second" : "first" })}
                  >
                    <span className="host-answer-mark" aria-hidden="true" />
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="host-results">
              <span>Guest votes</span>
              {votes ? (
                <ul>
                  {partners.map((name, j) => (
                    <li key={j}>
                      <span>
                        {name}: {tally[j]} {tally[j] === 1 ? "vote" : "votes"}
                      </span>
                      <span className="host-results-bar" aria-hidden="true">
                        <i style={{ width: (tally[j] / votes) * 100 + "%" }} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No votes yet.</p>
              )}
            </div>
          </fieldset>
        );
      })}
      <p>Changing a question starts a fresh vote.</p>
      <div className="actions">
        <button
          className="btn secondary"
          type="button"
          disabled={busy || questions.length >= 6}
          onClick={() => edit([...questions, blank()])}
        >
          Add question
        </button>
        <button className="btn" disabled={busy} onClick={save}>
          Save game
        </button>
      </div>
      <p role="status">{status}</p>
    </div>
  );
}
