"use client";

import { useRef, useState } from "react";
import { words, type Language } from "./languages";
import { newId, storyTextLimits } from "./shared";

export function GuestMessage({ token, open, language }: { token: string; open: boolean; language: Language }) {
  const labels = words(language);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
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

  if (!open && !requestId.current) return null;
  return (
    <details className="guest-message">
      <summary>{labels.leaveMessage}</summary>
      {status === "sent" ? (
        <p role="status">{labels.messageSent}</p>
      ) : (
        <form className="guest-fields" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <p>{labels.messageHelp}</p>
          <label>
            {labels.messageText}
            <textarea required rows={3} maxLength={storyTextLimits.caption} value={message}
              disabled={status !== "editing"} onChange={(event) => setMessage(event.target.value)} />
          </label>
          <label>
            {labels.byline} <small>{labels.optional}</small>
            <input maxLength={storyTextLimits.byline} value={name}
              disabled={status !== "editing"} onChange={(event) => setName(event.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="btn" disabled={status === "sending" || !message.trim() || (!open && status === "editing")}>
            {status === "retry" ? labels.retryMessage : labels.sendMessage}
          </button>
        </form>
      )}
    </details>
  );
}
