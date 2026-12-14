"use client";

import { useId, useState } from "react";
import { gamePromptLength, gameQuestionLimit, type GameQuestion } from "./design";
import { Select } from "../ui/select";

type Row = { prompt: string; answer: GameQuestion["answer"] | "" };

export function GameEditor({ game, partners, onSave }: {
  game: GameQuestion[];
  partners: readonly [string, string];
  onSave: (game: GameQuestion[]) => void;
}) {
  const [rows, setRows] = useState<Row[]>(game);
  const [status, setStatus] = useState("");
  const id = useId();

  function change(index: number, patch: Partial<Row>) {
    setStatus("");
    setRows(current => current.map((row, position) => position === index ? { ...row, ...patch } : row));
  }

  return (
    <details className="print-customize print-game">
      <summary>Who’s more likely to…?</summary>
      <form onSubmit={(event) => {
        event.preventDefault();
        const updated = rows.flatMap(({ prompt, answer }) => prompt.trim() && answer ? [{ prompt: prompt.trim(), answer }] : []);
        if (updated.length !== rows.length) {
          setStatus("Write a question and choose an answer for every row.");
          return;
        }
        onSave(updated);
        setStatus(updated.length ? "Game added to the proof." : "Game removed from the proof.");
      }}>
        <p>Write your questions and choose the couple’s answers. The newspaper prints the options and an answer key.</p>
        {rows.map((row, index) => (
          <fieldset key={index}>
            <label>
              Question {index + 1}
              <input required maxLength={gamePromptLength} value={row.prompt} placeholder="Start the dancing?"
                onChange={(event) => change(index, { prompt: event.target.value })} />
            </label>
            <div>
              <label htmlFor={`${id}-answer-${index}`}>Answer {index + 1}</label>
              <Select id={`${id}-answer-${index}`} required value={row.answer}
                onChange={(event) => change(index, { answer: event.target.value as Row["answer"] })}>
                <option value="">Choose an answer</option>
                <option value="first">{partners[0]}</option>
                <option value="second">{partners[1]}</option>
              </Select>
            </div>
            <button type="button" className="link" onClick={() => {
              setRows(current => current.filter((_, position) => position !== index));
              setStatus("");
            }}>Remove question {index + 1}</button>
          </fieldset>
        ))}
        <div className="game-editor-actions">
          <button type="button" className="link" disabled={rows.length >= gameQuestionLimit} onClick={() => {
            setRows(current => [...current, { prompt: "", answer: "" }]);
            setStatus("");
          }}>Add a question</button>
          {(rows.length > 0 || game.length > 0) && <button type="submit" className="btn">Update game</button>}
        </div>
        {status && <p role="status">{status}</p>}
      </form>
    </details>
  );
}
