import Link from "next/link";
import { SitePage } from "../site-chrome";
import { SupportLink } from "../support";

export const metadata = { title: "Contact | Guestpaper", description: "How to reach Guestpaper for help with your wedding, a refund, or a privacy request." };

export default function ContactPage() {
  return (
    <SitePage active="/contact">
      <header className="site-intro">
        <h1>Contact</h1>
        <p>A person reads every message. Tell us what you were trying to do.</p>
      </header>
      <div className="site-prose">
        <section>
          <h2>Hosts and couples</h2>
          <p>Write to <SupportLink subject="Guestpaper help" />. Send the email you signed in with and the wedding’s name, and say what happened. We reply within two business days, and sooner in the week of a wedding. Many answers are already in <Link className="link" href="/help">Help</Link>.</p>
        </section>
        <section>
          <h2>Guests</h2>
          <p>To remove your photo or note, ask the couple. Only they can see it and delete it. <Link className="link" href="/privacy#remove">See how removal works</Link>. If you can’t reach them, write to us and we’ll help.</p>
        </section>
        <section>
          <h2>Refunds, privacy and legal</h2>
          <p>For a refund, see the <Link className="link" href="/refunds">refunds page</Link>. To ask about your data, or to ask us to delete your account, write to <SupportLink subject="Guestpaper privacy" />. Our <Link className="link" href="/privacy">privacy</Link> and <Link className="link" href="/terms">terms</Link> pages explain the rest.</p>
        </section>
      </div>
    </SitePage>
  );
}
