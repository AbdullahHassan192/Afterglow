"use client";

import { useCallback, useEffect, useState } from "react";
import { Brand } from "../brand";
import { track, useAnalyticsView } from "../analytics/browser";
import { trackModeration } from "../analytics/moderation";
import { ScreenControls,screenRequest,StoryInbox } from "../guest/inbox";
import { isUUID, screenFields, type Inbox, type Moderation } from "../guest/shared";
import { useInbox } from "../guest/use-inbox";

export default function Review() {
  const [key, setKey] = useState("");
  const [expired, setExpired] = useState(false);
  // Opened without a review link at all, or with one that is cut off.
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const token = location.hash.slice(1);
    if (isUUID(token)) setKey(token);
    else setMissing(true);
  }, []);
  const load = useCallback(async (): Promise<Inbox> => {
    const response = await fetch("/api/demo", { headers: { Authorization: "Bearer " + key }, cache: "no-store" });
    if (response.status === 404) setExpired(true);
    if (!response.ok) throw new Error();
    return response.json();
  }, [key]);
  const { data, error, refresh, mutate } = useInbox(key && !expired && !missing ? load : null);
  const analytics = { mode: "unknown", ...data?.analytics, actor_role: "moderator", surface: "inbox" } as const;
  useAnalyticsView("moderator_review_opened", analytics, data ? (data.analytics?.room_id ?? "review") : false);
  async function moderate(edit: Moderation) {
    const result = await fetch("/api/demo", {
      method: "PATCH",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    if (result.status === 404) setExpired(true);
    if (!result.ok) {
      track("story_moderation_failed", { ...analytics, story_key: edit.id, error_code: result.status === 409 ? "conflict" : "unavailable" });
      throw new Error("Couldn’t update that story. Close it and refresh the inbox.");
    }
    trackModeration(analytics, edit, data?.stories.find(story => story.id === edit.id));
    await refresh();
  }
  return (
    <main className="helper-review">
      <header className="review-identity"><Brand /></header>
      <h1>Review guest photos and messages</h1>
      {missing ? (
        <p>
          This page needs the private review link the couple sent you. Open that link again, or check that it was
          copied in full. It ends with a long code after the # sign.
        </p>
      ) : expired ? (
        <p>This link is no longer active. Ask the couple for a new review link.</p>
      ) : (
        <>
          <p>Keep this link private. You can edit and publish stories for this wedding.</p>
          {error && <p role="alert">{error}</p>}
          {data ? (
            <><details className="helper-screen"><summary>Projector and approval settings</summary>
            <ScreenControls inbox={data} update={change=>mutate(
              current=>({...current,screen:{...current.screen,...screenFields(change)}}),
              async()=>{
                const res=await fetch("/api/demo",{method:"PATCH",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(screenRequest(change))});
                if(!res.ok)throw new Error();
              })}/></details><StoryInbox capacity={data.capacity} stories={data.stories} moderate={moderate} refresh={refresh} /></>
          ) : (
            !error && <p>Opening inbox…</p>
          )}
        </>
      )}
    </main>
  );
}
