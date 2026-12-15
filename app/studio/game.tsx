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
      <p>Add up to six questions. Choose your own answers and compare them with your guests' votes here.</p>
      {questions.map((q, i) => {
        const tally = tallies[q.id] ?? [0, 0];
        return (
          <fieldset className="ballot" key={i} disabled={busy}>
            <label>
              Question {i + 1}
              <input
                maxLength={100}
                value={q.prompt}
                placeholder="cry during the vows?"
                onChange={(e) => change(i, { prompt: e.target.value, id: newId() })}
              />
            </label>
            <p>Your answer</p>
            {partners.map((name, j) => (
              <button
                key={j}
                aria-pressed={q.answer === (j ? "second" : "first")}
                onClick={() => change(i, { answer: j ? "second" : "first" })}
              >
                {name} · {tally[j]} votes
              </button>
            ))}
            <button className="btn danger small" type="button" onClick={() => edit(questions.filter((_, k) => i !== k))}>
              Remove question
            </button>
          </fieldset>
        );
      })}
      <p>Changing a question starts a fresh vote.</p>
      <button
        className="btn secondary small"
        type="button"
        disabled={busy || questions.length >= 6}
        onClick={() =>
          edit([...questions, blank()])
        }
      >
        Add question
      </button>
      <button className="btn" disabled={busy} onClick={save}>
        Save game
      </button>
      <p role="status">{status}</p>
    </div>
  );
}
