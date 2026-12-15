"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { db } from "./supabase";
import { resetHostAnalytics, track } from "../analytics/browser";

const hostAnalytics = { actor_role: "host", mode: "rehearsal", surface: "studio" } as const;

type EmailLink = { draftId: string | null } | { problem: "browser" | "invalid" } | null;
let emailLinkRequest: { url: string; result: Promise<EmailLink> } | undefined;

function finishEmailLink(): Promise<EmailLink> {
  const url = new URL(location.href);
  const code = url.searchParams.get("code");
  const hasError = url.searchParams.has("error") || new URLSearchParams(url.hash.slice(1)).has("error");
  if (!db || (!code && !hasError)) return Promise.resolve(null);
  if (emailLinkRequest?.url === url.href) return emailLinkRequest.result;

  const result = (async (): Promise<EmailLink> => {
    if (!code || hasError) {
      track("host_auth_failed", { ...hostAnalytics, auth_method: "link", error_code: "auth_invalid" });
      return { problem: "invalid" };
    }
    try {
      const { data, error } = await db!.auth.exchangeCodeForSession(code);
      if (error) {
        const problem = error.name === "AuthPKCECodeVerifierMissingError" ? "browser" : "invalid";
        track("host_auth_failed", { ...hostAnalytics, auth_method: "link", error_code: problem === "browser" ? "auth_wrong_browser" : "auth_invalid" });
        return { problem };
      }
      history.replaceState(null, "", url.pathname);
      const draftId = url.searchParams.get("save");
      track("host_auth_completed", { ...hostAnalytics, auth_method: "link", intent: draftId ? "save" : "sign_in" }, { authToken: data.session?.access_token });
      return { draftId };
    } catch {
      track("host_auth_failed", { ...hostAnalytics, auth_method: "link", error_code: "network" });
      return { problem: "invalid" };
    }
  })();
  emailLinkRequest = { url: url.href, result };
  return result;
}

export function useHost() {
  const [host, setHost] = useState<User | null>();
  const [emailLink, setEmailLink] = useState<EmailLink>();
  useEffect(() => {
    if (!db) {
      setHost(null);
      setEmailLink(null);
      return;
    }
    let active = true;
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") resetHostAnalytics();
      setHost(session?.user ?? null);
    });
    finishEmailLink().then(result => { if (active) setEmailLink(result); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  return { host, emailLink };
}

export function EmailLinkProblem({ problem }: { problem: "browser" | "invalid" }) {
  const [status, setStatus] = useState("");
  return <section className="library">
    <h1>{problem === "browser" ? "Open this link in your original tab" : "This sign-in link didn't work"}</h1>
    {problem === "browser" ? <>
      <p>Copy the link and paste it into the Afterglow tab where you asked for the email.
        That tab uses the browser profile where your draft and sign-in request are stored.</p>
      <button className="btn" onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          setStatus("Link copied. Paste it into the address bar of your original Afterglow tab.");
        } catch {
          setStatus("Copy the link directly from this tab's address bar.");
        }
      }}>Copy sign-in link</button>
      {status && <p role="status">{status}</p>}
    </> : <p>Return to the editor and request a fresh link. Any edits saved in this browser are still there.</p>}
    <button className="link" onClick={() => location.replace(location.pathname)}>Continue in this tab</button>
  </section>;
}

const codesEnabled = process.env.NEXT_PUBLIC_AUTH_METHOD === "code";
const pendingEmail = "afterglow:verification";
export function SignIn({ draftId, onVerified }: { draftId?: string; onVerified?: (owner: string) => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const pending = codesEnabled && sessionStorage.getItem(pendingEmail);
    if (pending) {
      setEmail(pending);
      setSent(true);
    }
  }, []);

  if (!db) return <section className="sign-in">
    <h2 id="sign-title">Save on this device</h2>
    <p>This studio needs a Supabase connection to save weddings to an account. You can still edit and download a front page.</p>
  </section>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const address = email.trim();
    const authMethod = codesEnabled ? "code" : "link";
    try {
      if (sent) {
        const { data, error } = await db!.auth.verifyOtp({ email: address, token: token.trim(), type: "email" });
        if (error || !data.user) {
          track("host_auth_failed", { ...hostAnalytics, auth_method: "code", error_code: "auth_invalid" });
          setError("That code didn't work. Check the latest email or request another code.");
          return;
        }
        sessionStorage.removeItem(pendingEmail);
        track("host_auth_completed", { ...hostAnalytics, auth_method: "code", intent: draftId ? "save" : "sign_in" }, { authToken: data.session?.access_token });
        onVerified?.(data.user.id);
      } else {
        track("host_auth_requested", { ...hostAnalytics, auth_method: authMethod, intent: draftId ? "save" : "sign_in" });
        const redirect = new URL(location.pathname, location.origin);
        if (draftId) redirect.searchParams.set("save", draftId);
        const { error } = await db!.auth.signInWithOtp({ email: address, options: { emailRedirectTo: redirect.href } });
        if (error) {
          track("host_auth_request_result", { ...hostAnalytics, auth_method: authMethod, outcome: "failed", error_code: error.status === 429 ? "rate_limited" : "unavailable" });
          setError(error.status === 429 ? "Too many email requests. Wait before trying again."
            : error.code === "email_address_not_authorized" || /not authorized/i.test(error.message)
            ? "Sign-in is currently limited to invited hosts. Your local draft is still available."
            : "We couldn't send the email. Check your address and try again.");
          return;
        }
        if (codesEnabled) sessionStorage.setItem(pendingEmail, address);
        track("host_auth_request_result", { ...hostAnalytics, auth_method: authMethod, outcome: "accepted" });
        setSent(true);
      }
    } catch {
      if (sent) track("host_auth_failed", { ...hostAnalytics, auth_method: authMethod, error_code: "network" });
      else track("host_auth_request_result", { ...hostAnalytics, auth_method: authMethod, outcome: "failed", error_code: "network" });
      setError("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  let instruction = draftId ? "Enter your email to save this wedding. Your local draft stays in this browser. Open the email here to finish saving."
    : "Enter your email to open your weddings.";
  let action = codesEnabled ? "Email me a code" : "Email me a sign-in link";
  if (sent && codesEnabled) {
    instruction = "Enter the code we sent to " + email + ".";
    action = onVerified ? "Verify and save" : "Sign in";
  } else if (sent) {
    instruction = "Open the link we sent to " + email + " in this same browser and profile.";
    if (draftId) instruction += " Afterglow will save your wedding when you sign in.";
  }
  return <form className="sign-in" onSubmit={submit}>
    <h2 id="sign-title">{sent ? "Check your email" : onVerified ? "Save your wedding" : "Sign in to Afterglow"}</h2>
    <p>{instruction}</p>
    {sent ? codesEnabled && <label>Email code<input autoFocus required inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6,10}" maxLength={10} value={token} onChange={e => setToken(e.target.value.trim())} /></label> :
      <label>Email address<input autoFocus required type="email" autoComplete="email"
        value={email} onChange={e => setEmail(e.target.value)} /></label>}
    {error && <p role="alert">{error}</p>}
    {(!sent || codesEnabled) && <button disabled={busy} className="btn">{busy ? "Please wait…" : action}</button>}
    {sent && <button type="button" className="link" disabled={busy} onClick={() => {
      sessionStorage.removeItem(pendingEmail);
      setError(""); setSent(false); setToken("");
    }}>Change email or try again</button>}
    {/* Someone signing in for the first time has nothing to sign in to yet. */}
    {!sent && !onVerified && !draftId && <p className="sign-in-new">New here? <Link className="link" href="/studio/new">Start a rehearsal</Link></p>}
  </form>;
}
