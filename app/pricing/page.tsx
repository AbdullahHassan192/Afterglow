import { SitePage } from "../site-chrome";
import { stripeSettings } from "../checkout/server";
import PricingOffer from "./pricing-offer";

export const metadata = { title: "Pricing | Guestpaper", description: "Rehearse for free. Guestpaper’s Wedding Edition costs $39 USD once per wedding." };

export default function PricingPage() {
  return (
    <SitePage active="/pricing">
      <header className="site-intro">
        <h1>Rehearse for free</h1>
        <p>Try your guest QR code, venue screen, and newspaper before going live. Guests always take part for free.</p>
      </header>
      <PricingOffer paymentMode={stripeSettings()?.live ? "live" : "test"} testCheckout={stripeSettings()?.live === false} />
    </SitePage>
  );
}
