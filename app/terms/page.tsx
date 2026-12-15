import Link from "next/link";
import { editionPrice, weddingEdition } from "../checkout/offer";
import { SitePage } from "../site-chrome";
import { SupportLink } from "../support";

export const metadata = { title: "Terms | Guestpaper", description: "The terms for hosting a wedding on Guestpaper and for sending photos and notes as a guest." };

export default function TermsPage() {
  return (
    <SitePage active="/terms">
      <header className="site-intro">
        <h1>Terms</h1>
        <p>The rules for hosting a wedding on Guestpaper and for sending a photo or note as a guest.</p>
      </header>
      <div className="site-prose">
        <section>
          <h2>Using Guestpaper</h2>
          <p>By using Guestpaper you agree to these terms. Guests can send photos and notes without an account. Hosts sign in with an email link to keep a wedding. If you use Guestpaper for someone else’s wedding, you confirm you can accept these terms for them.</p>
        </section>
        <section>
          <h2>Rehearsals and going live</h2>
          <p>A rehearsal is a free 24-hour practice run. It has a watermark, a lower guest limit, and links that stop working when it ends. Going live is a one-time payment of {editionPrice} USD for one wedding. It opens that wedding to up to {weddingEdition.capacity} photos and notes from guests in total, removes the watermark and keeps the wedding in your account until you delete it. Guests never pay. <Link className="link" href="/pricing">See what going live includes</Link></p>
          <p>Stripe processes payment. Prices are in US dollars, and your bank may add currency or card fees. Refunds are covered on the <Link className="link" href="/refunds">refunds page</Link>.</p>
        </section>
        <section>
          <h2>Photos and notes</h2>
          <p>The person who sends a photo or note owns it. By sending it you let the host and Guestpaper store it, show it on the projector and in the online newspaper, and print it in the newspaper for that wedding. This permission is only for running that wedding and ends when it is deleted. Guestpaper doesn’t use guest photos or notes for advertising.</p>
          <p>Only send photos and notes you have the right to share, and only photos that people at the wedding would expect to be shared. Don’t send anything illegal, hateful, sexual, or that targets or harasses someone, or anything that infringes someone else’s rights.</p>
          <p>Hosts decide what appears. New photos and notes wait for review unless you turn on automatic approval, and with automatic approval on, you’re responsible for what appears. We can remove content or close a wedding that breaks these terms or the law.</p>
        </section>
        <section>
          <h2>Your wedding, your responsibility</h2>
          <ul>
            <li>Keep your sign-in link, reviewer link, projector link and newspaper link within the group you intend. Anyone with a link can use it.</li>
            <li>Tell guests their photos will be shown and printed. The privacy notice for guests is on the <Link className="link" href="/privacy">privacy page</Link>.</li>
            <li>Download your photos and print your newspaper before you delete a wedding. Deleted photos can’t be restored.</li>
            <li>Check your printed newspaper before sending it to a printer. We aren’t responsible for how a print shop or your browser prints.</li>
          </ul>
        </section>
        <section>
          <h2>Availability and changes</h2>
          <p>We work to keep Guestpaper running during your reception, but we can’t promise it will always be available or error-free. Rehearse on your venue’s Wi-Fi and keep a downloaded copy of your photos. We may change Guestpaper, these terms or the price. A change to the price doesn’t affect a wedding you’ve already paid for, and we’ll update the date below when these terms change.</p>
        </section>
        <section>
          <h2>Liability</h2>
          <p>Guestpaper is provided as it is. To the extent the law allows, our liability for any claim about a wedding is limited to what you paid for that wedding. We aren’t liable for lost memories or events, or for content that guests send. Nothing here limits rights you have that can’t be limited by law.</p>
        </section>
        <section>
          <h2>Questions</h2>
          <p>Write to <SupportLink subject="Guestpaper terms" /> or see <Link className="link" href="/contact">how to reach us</Link>. These terms were last updated on 15 December 2026.</p>
        </section>
      </div>
    </SitePage>
  );
}
