"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmailLinkProblem, SignIn, useHost } from "./auth";
import { db, listWeddings } from "./supabase";
import { couple, dateLine, title } from "./wedding";

export default function Library() {
  const { host, emailLink } = useHost();
  if (host === undefined || emailLink === undefined) return <p className="notice">Opening your papers…</p>;
  if (emailLink && "problem" in emailLink) return <EmailLinkProblem problem={emailLink.problem} />;
  if (!host) return <div className="library"><SignIn />
    <Link className="link" href="/studio/new">Open a draft on this device</Link></div>;
  return <Papers key={host.id} email={host.email} />;
}

function Papers({ email }: { email?: string }) {
  const [papers, setPapers] = useState<Awaited<ReturnType<typeof listWeddings>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    listWeddings().then(setPapers).catch(e => setError(e.message));
  }, []);

  return <section className="library">
    <h1>My papers</h1>
    <div className="account">
      <span>{email}</span>
      <button className="link" onClick={async () => {
        const { error } = await db!.auth.signOut({ scope: "local" });
        if (error) setError("We couldn't sign you out. Try again.");
      }}>Sign out</button>
    </div>
    {error && <p role="alert">{error} <button className="link" onClick={() => location.reload()}>Reload</button></p>}
    {!papers && !error && <p>Loading your papers…</p>}
    {papers?.map(w => <Link key={w.id} className="issue" href={"/studio/" + w.id}>
      <span><strong>{title(w)}</strong>{couple(w)} · {dateLine(w.wedding_date)}</span>
      <span className="link">Open paper</span>
    </Link>)}
    {papers?.length === 0 && <p>You haven't saved a paper yet.</p>}
    <Link href="/studio/new" className="link">Start or resume a draft on this device</Link>
  </section>;
}
