"use client";

import { setAnalyticsChoice, useAnalyticsAllowed } from "./browser";

export default function AnalyticsPreferences() {
  const allowed = useAnalyticsAllowed();
  return <details className="usage-preferences" id="usage-analytics">
    <summary>Usage analytics</summary>
    <p>Share which steps work and where you get stuck. Your wedding photos, words and private links stay in Guestpaper.</p>
    <label><input type="checkbox" checked={allowed} onChange={event => setAnalyticsChoice(event.target.checked)} /> Share usage events with PostHog</label>
  </details>;
}
