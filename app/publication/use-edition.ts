"use client";

import { useEffect, useState } from "react";
import { db } from "../studio/supabase";
import type { PublishedEdition } from "./edition";

export function useEdition(token: string, initial: PublishedEdition, samples = false) {
  const [edition, setEdition] = useState<PublishedEdition | null>(initial);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    let active = true;
    let connected = false;
    let request: AbortController | undefined;
    let queued = false;
    let lastCheck = 0;

    async function refresh() {
      if (!active || document.hidden) return;
      if (request) {
        queued = true;
        return;
      }
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 8000);
      try {
        const response = await fetch("/api/paper/" + token + (samples ? "?samples" : ""), { cache: "no-store", signal: request.signal });
        if (response.status === 404) {
          if (active) setEdition(null);
          return;
        }
        if (!response.ok) throw new Error();
        const data: PublishedEdition = await response.json();
        if (active) {
          setEdition(data);
          setReconnecting(false);
        }
      } catch {
        if (active) setReconnecting(true);
      } finally {
        clearTimeout(timeout);
        request = undefined;
        lastCheck = Date.now();
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    }

    const channel = db?.channel("edition:" + token, { config: { private: true } })
      .on("broadcast", { event: "changed" }, () => void refresh())
      .subscribe(status => {
        connected = status === "SUBSCRIBED";
        if (connected) void refresh();
      });
    const check = () => void refresh();
    // The studio's own preview: it shows a projector change at once, then reloads once the change has saved.
    const studio = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== window.parent || window.parent === window) return;
      const message = event.data as { type?: string; patch?: Partial<PublishedEdition> } | null;
      if (message?.type !== "guestpaper:screen") return;
      if (message.patch) {
        const patch = message.patch;
        setEdition((edition) => edition && { ...edition, ...patch });
      } else void refresh();
    };
    window.addEventListener("message", studio);
    const offline = () => setReconnecting(true);
    const timer = setInterval(() => {
      if (Date.now() - lastCheck >= (connected ? 15000 : 3500)) check();
    }, 3500);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("offline", offline);
    return () => {
      active = false;
      request?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", offline);
      window.removeEventListener("message", studio);
      if (channel) void db?.removeChannel(channel);
    };
  }, [token]);

  return { edition, reconnecting };
}
