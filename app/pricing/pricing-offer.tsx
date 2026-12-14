"use client";

import Link from "next/link";
import { track, useAnalyticsView } from "../analytics/browser";
import { editionBenefits, editionPrice, weddingEdition } from "../checkout/offer";
import { rehearsalLimit } from "../guest/shared";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing", placement: "pricing" } as const;

export default function PricingOffer() {
  useAnalyticsView("edition_offer_viewed", { ...visitor, offer_code: weddingEdition.code, payment_mode: "test",
    amount_minor: weddingEdition.amount, currency: weddingEdition.currency }, "pricing");

  return (
    <>
      <div className="pricing-plans">
        <section className="pricing-plan">
          <h2>Rehearsal</h2>
          <p className="plan-price">Free</p>
          <ul>
            <li>{rehearsalLimit} guest submissions across photos and messages</li>
            <li>A rehearsal guest QR code and venue screen preview</li>
            <li>A customizable newspaper with a rehearsal watermark</li>
            <li>A ZIP of the photos saved in the rehearsal</li>
          </ul>
          <Link className="btn live-primary" href="/studio/new" onClick={() => {
            track("home_cta_clicked", { ...visitor, cta: "create_wedding" });
          }}>Start a rehearsal</Link>
        </section>
        <section className="pricing-plan wedding-plan">
          <h2>Wedding Edition</h2>
          <p className="plan-price">{editionPrice} <small>USD once per wedding</small></p>
          <ul>{editionBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
          <p>When you’re ready, choose <strong>Go live</strong> under the rehearsal venue preview in your wedding studio.</p>
        </section>
      </div>
      <div className="pricing-note">
        <p>Checkout is in Stripe test mode. Test payments simulate the full unlock without charging you.</p>
        <Link className="link" href="/demo">Try the demo without an account</Link>
      </div>
    </>
  );
}
