import Link from "next/link";
import { SiteFooter, SiteHeader } from "./site-chrome";

// The same header and footer as every other page, so a wrong address still feels like Afterglow.
export default function MissingPage() {
  return (
    <div className="shell site-shell">
      <SiteHeader />
      <main>
        <header className="site-intro">
          <h1>We couldn’t find that page</h1>
          <p>Check the address. If you’re a wedding guest, ask the couple for their latest link.</p>
        </header>
        <div className="site-actions missing-actions">
          <Link className="btn" href="/">
            Afterglow home
          </Link>
          <Link className="link" href="/studio">
            My weddings
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
