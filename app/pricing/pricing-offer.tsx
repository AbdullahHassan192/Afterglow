"use client";

import { track, useAnalyticsView } from "../analytics/browser";
import { weddingEdition } from "../checkout/offer";
import { PricingPlans } from "./plans";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing", placement: "pricing" } as const;

export default function PricingOffer({ paymentMode }: { paymentMode: "test" | "live" }) {
  useAnalyticsView("edition_offer_viewed", { ...visitor, offer_code: weddingEdition.code, payment_mode: paymentMode,
    amount_minor: weddingEdition.amount, currency: weddingEdition.currency }, "pricing");

  return (
    <PricingPlans onDemo={() => track("home_cta_clicked", { ...visitor, cta: "create_wedding" })}
      onGoLive={() => track("home_cta_clicked", { ...visitor, cta: "price" })} />
  );
}
