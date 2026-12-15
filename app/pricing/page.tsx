import Link from "next/link";
import { SitePage } from "../site-chrome";
import { stripeSettings } from "../checkout/server";
import PricingOffer from "./pricing-offer";

export const metadata = { title: "Pricing | Afterglow", description: "Rehearse for free. Going live with Afterglow costs $39 USD once per wedding." };

export default function PricingPage() {
  return (
    <SitePage active="/pricing">
      <header className="site-intro">
        <h1>Rehearse for free</h1>
        <p>Try your table card, projector and newspaper before you go live. <span className="phrase">Guests always take part for free.</span></p>
      </header>
      <PricingOffer paymentMode={stripeSettings()?.live ? "live" : "test"} testCheckout={stripeSettings()?.live === false} />
      <p className="pricing-note">One payment per wedding. Within 14 days, and before the wedding, you can get it back. <Link className="link" href="/refunds">Read the refund policy</Link> or the <Link className="link" href="/terms">terms</Link>.</p>
    </SitePage>
  );
}
