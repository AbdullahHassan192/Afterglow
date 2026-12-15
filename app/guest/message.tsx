"use client";

import { useEffect, useRef, useState } from "react";
import { words, type Language } from "./languages";
import { newId, storyTextLimits } from "./shared";

export function GuestMessage({ token, open, language, defaultName = "" }: { token: string; open: boolean; language: Language; defaultName?: string }) {
  const labels = words(language);
  const [example, setExample] = useState("");
  const examples = [
    "Wishing you a lifetime of slow Sundays together.",
    "Thank you for letting us share this day with you.",
    "May there always be room for one more dance.",
    "Here's to many years of laughing at each other's jokes.",
    "May your home always be full of good food and good friends.",
    "So happy for you both. Today was beautiful.",
    "Wishing you patience, adventure and a lot of love.",
    "Cheers to the two of you and everything ahead.",
  ];
  const [message, setMessage] = useState("");
  const [name, setName] = useState(defaultName);
  const [status, setStatus] = useState<"editing" | "sending" | "retry" | "sent">("editing");
  const [error, setError] = useState("");
  const requestId = useRef<string>(null);
  const inFlight = useRef(false);

  async function send() {
    if (inFlight.current || !message.trim()) return;
    inFlight.current = true;
    requestId.current ??= newId();
    setStatus("sending");
    setError("");
    const form = new FormData();
    form.set("kind", "message");
    form.set("requestId", requestId.current);
    form.set("caption", message);
    form.set("byline", name);
    try {
      const response = await fetch("/api/join/" + token, { method: "POST", body: form, signal: AbortSignal.timeout(30000) });
      if (response.ok) {
        try { if (name.trim()) localStorage.setItem("afterglow:guest-name", name.trim()); } catch {}
        setStatus("sent");
      } else {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? labels.messageRetry);
        setStatus(response.status >= 500 ? "retry" : "editing");
      }
    } catch {
      setError(labels.messageRetry);
      setStatus("retry");
    } finally {
      inFlight.current = false;
    }
  }

  // Picked after mounting so the server and browser render the same placeholder.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setExample(examples[Math.floor(Math.random() * examples.length)]), []);

  if (!open && !requestId.current) return <p role="status">The couple isn’t taking notes right now.</p>;
  return (
    <section className="guest-note" aria-labelledby="guest-note-title">
      <h2 id="guest-note-title">{language==="en"?"Leave a note for the couple":labels.leaveMessage}</h2>
      {status === "sent" ? (
        <p role="status">{language==="en"?"Thanks for leaving us a note.":labels.messageSent}</p>
      ) : (
        <form className="guest-fields" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <label>
            {labels.messageText}
            <textarea placeholder={language==="en"?example:undefined} required rows={3} maxLength={storyTextLimits.caption} value={message}
              disabled={status !== "editing"} onChange={(event) => setMessage(event.target.value)} />
          </label>
          <label>
            {labels.yourName} <small>({labels.optional})</small>
            <input placeholder={language==="en"?"Leave empty for an anonymous note":undefined} autoComplete="name" maxLength={storyTextLimits.byline} value={name}
              disabled={status !== "editing"} onChange={(event) => setName(event.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="btn" disabled={status === "sending" || !message.trim() || (!open && status === "editing")}>
            {status === "retry" ? labels.retryMessage : language==="en"?"Send note":labels.sendMessage}
          </button>
        </form>
      )}
    </section>
  );
}
