"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { isUUID, newId } from "../guest/shared";
import { analyticsChoiceCookie, analyticsConfigured, hasAnalyticsChoice, type AnalyticsContext, type EventName, type EventProperties } from "./events";

const changed = "guestpaper:analytics-choice";
const prefix = "guestpaper:analytics:";
const captured = new Set<string>();
const fallback = new Map<string, string>();
const visitTimeout = 30 * 60 * 1000;

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}

export function analyticsAllowed() {
  return analyticsConfigured && typeof document !== "undefined" && hasAnalyticsChoice(document.cookie);
}

export function useAnalyticsAllowed() {
  return useSyncExternalStore(subscribe, analyticsAllowed, () => false);
}

export function setAnalyticsChoice(allowed: boolean) {
  if (!analyticsConfigured) return;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${analyticsChoiceCookie}=${allowed ? "on" : "off"}; Path=/; Max-Age=15552000; SameSite=Lax${secure}`;
  if (!allowed) {
    try {
      for (const storage of [localStorage, sessionStorage]) {
        for (const key of Object.keys(storage)) if (key.startsWith(prefix)) storage.removeItem(key);
      }
    } catch { /* The cookie still controls collection when storage is unavailable. */ }
    fallback.clear();
    captured.clear();
  }
  window.dispatchEvent(new Event(changed));
}

function scope(properties: AnalyticsContext) {
  if (properties.actor_role === "display") return "display:" + (properties.screen_session_id ?? "screen");
  if (properties.actor_role === "moderator") return "moderator:" + (properties.room_id ?? "room");
  if (properties.actor_role === "guest" || properties.actor_role === "reader") return "guest:" + (properties.room_id ?? "room");
  return "host";
}

function analyticsIds(properties: AnalyticsContext) {
  const roleScope = scope(properties);
  const browserKey = prefix + roleScope;
  const visitKey = prefix + "visit:" + roleScope;
  let browserId = fallback.get(browserKey) ?? properties.screen_session_id ?? newId();
  let visitId = fallback.get(visitKey) ?? newId();
  try {
    const persistent = properties.actor_role !== "display";
    const stored = persistent ? localStorage.getItem(browserKey) : null;
    if (isUUID(stored)) browserId = stored;
    if (persistent) localStorage.setItem(browserKey, browserId);
    const previous = sessionStorage.getItem(visitKey)?.split("|");
    if (previous && isUUID(previous[0])) visitId = Date.now() - Number(previous[1]) < visitTimeout ? previous[0] : newId();
    sessionStorage.setItem(visitKey, `${visitId}|${Date.now()}`);
  } catch { /* Session-memory identities still work with browser storage disabled. */ }
  fallback.set(browserKey, browserId);
  fallback.set(visitKey, visitId);
  return { browserId, visitId };
}

export function resetHostAnalytics() {
  for (const key of [prefix + "host", prefix + "visit:host"]) fallback.delete(key);
  try {
    localStorage.removeItem(prefix + "host");
    sessionStorage.removeItem(prefix + "visit:host");
  } catch { /* Storage can be unavailable. */ }
}

export function analyticsHeaders(properties: AnalyticsContext, attemptId?: string) {
  const headers: Record<string, string> = {};
  if (!analyticsAllowed()) return headers;
  const { browserId, visitId } = analyticsIds(properties);
  headers["X-Guestpaper-Analytics-Id"] = browserId;
  headers["X-Guestpaper-Analytics-Visit"] = visitId;
  if (attemptId) headers["X-Guestpaper-Analytics-Attempt"] = attemptId;
  return headers;
}

export function track<T extends EventName>(event: T, properties: EventProperties<T>, options?: { once?: string; authToken?: string }) {
  if (!analyticsAllowed()) return;
  const { browserId, visitId } = analyticsIds(properties);
  if (options?.once) {
    const key = `${event}:${visitId}:${options.once}`;
    if (captured.has(key)) return;
    captured.add(key);
  }
  const width = window.innerWidth;
  const deviceClass = width < 640 ? "mobile" : width < 1024 ? "tablet" : "desktop";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options?.authToken) headers.Authorization = "Bearer " + options.authToken;
  void fetch("/api/analytics", {
    method: "POST", headers, keepalive: true, referrerPolicy: "no-referrer",
    body: JSON.stringify({ event, browser_id: browserId, properties: {
      ...properties, visit_id: visitId, device_class: deviceClass,
      guest_visit_id: properties.actor_role === "guest" ? visitId : undefined,
    } }),
  }).catch(() => {});
}

export function useAnalyticsView<T extends EventName>(event: T, properties: EventProperties<T>, key: string | false) {
  const allowed = useAnalyticsAllowed();
  const emit = useEffectEvent(() => { if (key) track(event, properties, { once: key }); });
  useEffect(() => {
    if (!allowed || !key) return;
    function view() { if (!document.hidden) emit(); }
    view();
    document.addEventListener("visibilitychange", view);
    return () => document.removeEventListener("visibilitychange", view);
  }, [allowed, key]);
}
