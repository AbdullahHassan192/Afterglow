"use client";

import Link from "next/link";
import { track, useAnalyticsView } from "../analytics/browser";
import { editionBenefits, editionPrice, weddingEdition } from "../checkout/offer";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing", placement: "pricing" } as const;

export default function PricingOffer({paymentMode,testCheckout}:{paymentMode:"test"|"live";testCheckout:boolean}) {
  useAnalyticsView("edition_offer_viewed", { ...visitor, offer_code: weddingEdition.code, payment_mode: paymentMode,
    amount_minor: weddingEdition.amount, currency: weddingEdition.currency }, "pricing");

  return (
    <>
      <div className="pricing-plans">
        <section className="pricing-plan">
          <h2>Rehearsal</h2>
          <p className="plan-price">Free</p>
          <ul>
            <li>Five photos and three notes from guests, plus sample content to try. No account needed.</li>
            <li>A table card, projector and guest game</li>
            <li>A customizable newspaper with a rehearsal watermark</li>
            <li>A download of the photos sent to the rehearsal</li>
          </ul>
          <Link className="btn" href="/studio/new" onClick={() => {
            track("home_cta_clicked", { ...visitor, cta: "create_wedding" });
          }}>Try the demo</Link>
        </section>
        <section className="pricing-plan wedding-plan">
          <h2>Go live</h2>
          <p className="plan-price">{editionPrice} <small>USD once per wedding</small></p>
          <ul>{editionBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
          <p>When you’re ready, choose <strong>Go live: {editionPrice}</strong> at the top of your wedding studio.</p>
        </section>
      </div>
      <div className="pricing-note">
        {testCheckout && <p>Stripe test checkout does not charge you.</p>}
        <Link className="link" href="/studio/new">Try the demo without an account</Link>
      </div>
    </>
  );
}
