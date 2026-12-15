import Link from "next/link";
import { editionPrice } from "../checkout/offer";
import { SitePage } from "../site-chrome";
import { SupportLink } from "../support";

export const metadata = { title: "Refunds | Guestpaper", description: "When you can get your money back for going live, and how to ask." };

export default function RefundsPage() {
  return (
    <SitePage active="/refunds">
      <header className="site-intro">
        <h1>Refunds</h1>
        <p>When you can get your {editionPrice} back, and how to ask.</p>
      </header>
      <div className="site-prose">
        <section>
          <h2>Try before you pay</h2>
          <p>A rehearsal is free and covers the table card, guest page, projector, game and newspaper. Try all of it first, so you know what you’re paying for.</p>
        </section>
        <section>
          <h2>When we refund</h2>
          <ul>
            <li>Within 14 days of payment, if you change your mind and the wedding hasn’t happened yet.</li>
            <li>At any time, if you were charged twice, or if Guestpaper’s fault stopped you from collecting photos, showing the projector or printing your newspaper and we couldn’t fix it.</li>
          </ul>
          <p>We refund the full {editionPrice} to the card you paid with. Your bank usually shows it within 5 to 10 business days.</p>
        </section>
        <section>
          <h2>When we don’t</h2>
          <p>We can’t refund after the wedding if the product worked as described, for example if guests sent fewer photos than you hoped, or if a printer or browser printed the newspaper differently than you expected. If you have a problem, write to us first. We’d rather fix it.</p>
        </section>
        <section>
          <h2>How to ask</h2>
          <p>Write to <SupportLink subject="Guestpaper refund" /> from the email you signed in with, and tell us the wedding’s name. A refund closes the wedding: its links stop working and its photos are deleted after we confirm with you, so download them first. <Link className="link" href="/help#after">Download your photos</Link></p>
          <p>Stripe processes payment and refunds. <Link className="link" href="/terms">Read the terms</Link></p>
        </section>
      </div>
    </SitePage>
  );
}
