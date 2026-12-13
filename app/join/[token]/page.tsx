import Link from "next/link";
import { guestEntrySource } from "../../analytics/events";
import { loadGuestPage } from "../../guest/server";
import GuestEditor from "../../guest/editor";
import { GuestUnavailableEvent } from "../../guest/unavailable-event";
import "../../guest/guest.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Share a photo or message | Guestpaper",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function JoinPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ via?: string }> }) {
  const { token } = await params;
  const { via } = await searchParams;
  try {
    const wedding = await loadGuestPage(token);
    if (wedding) return <GuestEditor wedding={wedding} token={token} entrySource={guestEntrySource(via)} />;
    return <GuestNotice heading="This guest link is no longer active"
      copy="Ask the couple for their current link." />;
  } catch {
    return <GuestNotice heading="Guestpaper is temporarily unavailable"
      copy="Reload this page to try again." unavailable />;
  }
}

function GuestNotice({ heading, copy, unavailable = false }: { heading: string; copy: string; unavailable?: boolean }) {
  return <main className="guest-shell">
    <GuestUnavailableEvent unavailable={unavailable} />
    <Link href="/" className="guest-logo">Guestpaper</Link>
    <section className="guest-heading">
      <h1>{heading}</h1>
      <p>{copy}</p>
    </section>
  </main>;
}
