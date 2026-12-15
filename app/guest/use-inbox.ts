"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Supabase URLs expire after five minutes. Reuse them between inbox checks.
export function cacheInboxPhotos() {
  const cache = new Map<string, { url: string; refreshAt: number }>();
  return async (paths: string[], sign: (paths: string[]) => Promise<{ path: string | null; signedUrl: string | null }[] | null>) => {
    const now = Date.now();
    const stale = paths.filter(path => (cache.get(path)?.refreshAt ?? 0) <= now);
    if (stale.length) {
      const signed = await sign(stale);
      for (const photo of signed ?? []) {
        if (photo.path && photo.signedUrl) cache.set(photo.path, { url: photo.signedUrl, refreshAt: now + 180_000 });
      }
    }
    return new Map(paths.map(path => [path, cache.get(path)?.url]));
  };
}

export function useInbox<T>(load: (() => Promise<T>) | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const request = useRef(0);
  const pending = useRef(false);
  // Saves in flight. Polls wait for them, so an old copy can't undo a change the screen already shows.
  const mutating = useRef(0);
  const refresh = useCallback(async () => {
    if (!load) return;
    const current = ++request.current;
    pending.current = true;
    try {
      const next = await load();
      if (current !== request.current) return;
      setData(next);
      setError("");
    } catch {
      if (current === request.current) setError("Couldn't refresh the inbox. Check your connection and try again.");
    } finally {
      if (current === request.current) pending.current = false;
    }
  }, [load]);

  // Shows a change at once, saves it, then reloads to confirm. A failed save reloads too, which undoes it.
  const mutate = useCallback(async (update: (data: T) => T, save: () => Promise<unknown>) => {
    request.current++;
    pending.current = false;
    mutating.current++;
    setData((data) => (data === undefined ? data : update(data)));
    try {
      await save();
    } finally {
      if (--mutating.current === 0) void refresh();
    }
  }, [refresh]);

  useEffect(() => {
    if (!load) return;
    void refresh();
    const check = () => { if (!document.hidden && !pending.current && !mutating.current) void refresh(); };
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      request.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [load, refresh]);

  return { data, error, refresh, mutate };
}
