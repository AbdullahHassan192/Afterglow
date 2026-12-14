"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { analyticsHeaders, track, useAnalyticsView } from "../analytics/browser";
import { useHost } from "../studio/auth";
import { db } from "../studio/supabase";
import { editionPrice, weddingEdition, type CheckoutState } from "./offer";

const checkoutAnalytics = { actor_role: "host", mode: "live", surface: "checkout" } as const;

async function checkout(weddingId: string, action: "status" | "start", signal?: AbortSignal) {
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  if (!token) throw new Error("Sign in to open checkout.");
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(action === "start" ? analyticsHeaders(checkoutAnalytics) : {}) },
    body: JSON.stringify({ weddingId, action }),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "Couldn't check your payment. Try again.");
  return result as { state: CheckoutState; url?: string };
}

export default function Purchase({ weddingId, result, paymentMode }: { weddingId: string; result: string | undefined; paymentMode: "test" | "live" }) {
  const { host } = useHost();
  const [state, setState] = useState<CheckoutState>();
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const studio = "/studio/" + weddingId;
  const returned = result === "returned";
  const context = { ...checkoutAnalytics, wedding_id: weddingId, payment_mode:paymentMode };
  const offer = { ...context, placement: "checkout", offer_code: weddingEdition.code, amount_minor: weddingEdition.amount, currency: weddingEdition.currency } as const;
  useAnalyticsView("edition_offer_viewed", offer, weddingId);
  useAnalyticsView("checkout_returned", { ...context, return_kind: result === "cancelled" ? "cancelled" : "returned" },
    (returned || result === "cancelled") && `${weddingId}:${result}`);
  useAnalyticsView("checkout_confirmation_pending_viewed", context, state === "pending" && weddingId);

  useEffect(() => {
    if (!host) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    async function check() {
      setChecking(true);
      setError("");
      try {
        const { state } = await checkout(weddingId, "status", controller.signal);
        if (controller.signal.aborted) return;
        setState(state);
        if ((state === "pending" || (returned && state === "ready")) && ++checks < 8) {
          timer = setTimeout(check, 3000);
          return;
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        track("checkout_failed", { ...checkoutAnalytics, wedding_id: weddingId, stage: "status", error_code: "unavailable" });
        setError(err instanceof Error ? err.message : "Couldn't check your payment. Try again.");
      }
      if (!controller.signal.aborted) setChecking(false);
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [host, weddingId, returned, attempt]);

  async function start() {
    setStarting(true);
    setError("");
    track("edition_upgrade_clicked", offer);
    try {
      const { state, url } = await checkout(weddingId, "start");
      if (url) {
        track("checkout_redirected", context);
        location.assign(url);
        return;
      }
      setState(state);
      if (state === "pending") setAttempt(attempt + 1);
    } catch (err) {
      track("checkout_failed", { ...context, stage: "start", error_code: "unavailable" });
      setError(err instanceof Error ? err.message : "Couldn't open Stripe Checkout. Try again.");
    }
    setStarting(false);
  }

  if (host === undefined) return <p role="status">Checking your sign-in…</p>;
  if (!host) return <>
    <p>{db ? "Sign in as the wedding owner to continue." : "Checkout is unavailable until the studio is connected."}</p>
    <Link className="btn" href={studio + "#reception"}>{db ? "Sign in to your wedding" : "Return to rehearsal"}</Link>
  </>;
  if (state === "paid") return <>
    <p role="status">Your wedding is live. Your new table card, projector and newspaper are ready in the studio.</p>
    <Link className="btn" href={studio + "#card"}>Open your table card</Link>
    <Link className="btn secondary" href={studio + "#newspaper"}>Open your newspaper</Link>
  </>;
  if (state === "unavailable") return <>
    <p>Checkout is currently unavailable.</p>
    <Link className="btn" href={studio + "#reception"}>Return to rehearsal</Link>
  </>;

  const confirming = returned || state === "pending";
  return <>
    {confirming && <p role="status">{checking ? "Confirming payment…" : "Payment confirmation is still pending."}</p>}
    {!confirming && result === "cancelled" && state === "ready" && <p role="status">Checkout cancelled. Your saved wedding and rehearsal are still available.</p>}
    {!confirming && checking && <p role="status">Checking your wedding…</p>}
    {error && <p role="alert">{error}</p>}
    {state === "ready" && !checking && (
      <button className="btn" type="button" disabled={starting} onClick={start}>
        {starting ? "Opening Stripe…" : "Continue to Stripe · " + editionPrice}
      </button>
    )}
    {(error || confirming) && !checking && <button className="btn secondary" type="button" disabled={starting} onClick={() => setAttempt(attempt + 1)}>
      Check again
    </button>}
    <Link className="btn secondary" href={studio + "#reception"}>Return to rehearsal</Link>
  </>;
}
