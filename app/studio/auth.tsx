"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { db } from "./supabase";

export function useHost() {
  const [host, setHost] = useState<User | null>();
  useEffect(() => {
    if (!db) return setHost(null);
    const { data } = db.auth.onAuthStateChange((_, session) => setHost(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return host;
}

const codesEnabled = process.env.NEXT_PUBLIC_AUTH_METHOD === "code";
const pendingEmail = "guestpaper:verification";
export function SignIn({ onVerified }: { onVerified?: (owner: string) => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const pending = codesEnabled && sessionStorage.getItem(pendingEmail);
    const url = new URL(window.location.href);
    if (url.searchParams.has("code") || url.searchParams.has("error") || url.hash.includes("error=")) {
      setError("This link expired or opened in a different browser. Request a new one here.");
    }
    if (pending) {
      setEmail(pending);
      setSent(true);
    }
  }, []);

  if (!db) return <section className="sign-in">
    <h2 id="sign-title">Save on this device</h2>
    <p>This studio needs a Supabase connection to save papers to an account. You can still edit and download a front page.</p>
  </section>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const address = email.trim();
    try {
      if (sent) {
        const { data, error } = await db!.auth.verifyOtp({ email: address, token: token.trim(), type: "email" });
        if (error || !data.user) {
          setError("That code didn't work. Check the latest email or request another code.");
          return;
        }
        sessionStorage.removeItem(pendingEmail);
        onVerified?.(data.user.id);
      } else {
        const { error } = await db!.auth.signInWithOtp({
          email: address, options: { emailRedirectTo: location.origin + location.pathname },
        });
        if (error) {
          setError(error.status === 429 ? "Too many email requests. Wait before trying again."
            : error.code === "email_address_not_authorized" || /not authorized/i.test(error.message)
            ? "This test project can only email members of the Supabase project team."
            : "We couldn't send the email. Check your address and try again.");
          return;
        }
        if (codesEnabled) sessionStorage.setItem(pendingEmail, address);
        setSent(true);
      }
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  let instruction = onVerified ? "Sign in to save this draft and reopen it on any device."
    : "Enter your email to open your saved papers.";
  let action = codesEnabled ? "Email me a code" : "Email me a sign-in link";
  if (sent && codesEnabled) {
    instruction = "Enter the code we sent to " + email + ".";
    action = onVerified ? "Verify and save" : "Sign in";
  } else if (sent) {
    instruction = "Open the link we sent to " + email + " in this browser.";
    if (onVerified) instruction += " Then choose Save and rehearse to save your draft.";
  }
  return <form className="sign-in" onSubmit={submit}>
    <h2 id="sign-title">{sent ? "Check your email" : onVerified ? "Save your paper" : "Sign in to Guestpaper"}</h2>
    <p>{instruction}</p>
    {sent ? codesEnabled && <label>Email code<input autoFocus required inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6,10}" maxLength={10} value={token} onChange={e => setToken(e.target.value.trim())} /></label> :
      <label>Email address<input autoFocus required type="email" autoComplete="email"
        value={email} onChange={e => setEmail(e.target.value)} /></label>}
    {error && <p role="alert">{error}</p>}
    {(!sent || codesEnabled) && <button disabled={busy} className="btn red">{busy ? "Please wait…" : action}</button>}
    {sent && <button type="button" className="link" disabled={busy} onClick={() => {
      sessionStorage.removeItem(pendingEmail);
      setError(""); setSent(false); setToken("");
    }}>Change email or try again</button>}
  </form>;
}
