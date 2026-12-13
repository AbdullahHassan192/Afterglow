import Link from "next/link";
import "./publication/publication.css";

export default function MissingPage() {
  return (
    <main className="publication-notice">
      <Link className="publication-brand" href="/">
        Guestpaper
      </Link>
      <h1>We couldn’t find that page</h1>
      <p>Check the address. If you’re a wedding guest, ask the couple for their latest link.</p>
      <div className="flex items-center gap-6 mt-6 flex-wrap">
        <Link className="btn" href="/">
          Guestpaper home
        </Link>
        <Link className="link" href="/studio">
          My weddings
        </Link>
      </div>
    </main>
  );
}
