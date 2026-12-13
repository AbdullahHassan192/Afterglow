"use client";

import { useCallback, useEffect, useState } from "react";
import { StoryInbox } from "../guest/inbox";
import { isUUID, type Inbox, type Moderation } from "../guest/shared";
import { useInbox } from "../guest/use-inbox";

export default function Review() {
  const [key, setKey] = useState("");
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const token = location.hash.slice(1);
    if (isUUID(token)) setKey(token);
    else setExpired(true);
  }, []);
  const load = useCallback(async (): Promise<Inbox> => {
    const response = await fetch("/api/demo", { headers: { Authorization: "Bearer " + key }, cache: "no-store" });
    if (response.status === 404) setExpired(true);
    if (!response.ok) throw new Error();
    return response.json();
  }, [key]);
  const { data, error, refresh } = useInbox(key && !expired ? load : null);
  async function moderate(edit: Moderation) {
    const result = await fetch("/api/demo", {
      method: "PATCH",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    if (result.status === 404) setExpired(true);
    if (!result.ok) throw new Error("Couldn’t update that story. Close it and refresh the inbox.");
    await refresh();
  }
  return (
    <main className="helper-review">
      <div className="logo">Guestpaper</div>
      <h1>Review guest stories</h1>
      {expired ? (
        <p>This link is no longer active. Ask the couple for a new review link.</p>
      ) : (
        <>
          <p>Keep this link private. You can edit and publish stories for this wedding.</p>
          {error && <p role="alert">{error}</p>}
          {data ? (
            <StoryInbox capacity={data.capacity} stories={data.stories} moderate={moderate} refresh={refresh} />
          ) : (
            !error && <p>Opening inbox…</p>
          )}
        </>
      )}
    </main>
  );
}
