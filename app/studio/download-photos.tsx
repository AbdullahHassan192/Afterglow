"use client";

import { useState } from "react";
import { db } from "./supabase";

export function DownloadPhotos({ weddingId, editorToken }: { weddingId: string; editorToken?: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function download() {
    setBusy(true);
    setStatus("");
    try {
      const token = editorToken ?? (await db!.auth.getSession()).data.session?.access_token;
      const result = await fetch("/api/photos", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ weddingId }),
      });
      if (!result.ok)
        throw new Error((await result.json().catch(() => null))?.error ?? "Couldn’t download photos.");
      const url = URL.createObjectURL(await result.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "Guestpaper-photos.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setStatus("Photo archive prepared.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Couldn’t download photos.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="copy-link">
      <button className="btn secondary small" disabled={busy} onClick={download}>
        {busy ? "Preparing photo archive…" : "Download photos (.zip)"}
      </button>
      <small role="status">{status}</small>
    </div>
  );
}
