import Link from "next/link";
import { loadGuestPage } from "../../guest/server";
import GuestEditor from "../../guest/editor";
import "../../guest/guest.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Make a guest cover | Guestpaper",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const wedding = await loadGuestPage(token);
    if (wedding) return <GuestEditor wedding={wedding} token={token} />;
    return <GuestNotice heading="This guest link is no longer active"
      copy="Ask the couple for their current link." />;
  } catch {
    return <GuestNotice heading="Guestpaper is temporarily unavailable"
      copy="Reload this page to try again." />;
  }
}

function GuestNotice({ heading, copy }: { heading: string; copy: string }) {
  return <main className="guest-shell">
    <Link href="/" className="guest-logo">Guestpaper</Link>
    <section className="guest-heading">
      <h1>{heading}</h1>
      <p>{copy}</p>
    </section>
  </main>;
}
