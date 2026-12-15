"use client";

import Link from "next/link";
import { get } from "idb-keyval";
import { useEffect, useState } from "react";
import { editionBenefits, editionPrice, rehearsalBenefits } from "../checkout/offer";
import { rehearsalKey, type RehearsalLink } from "../studio/rehearsal";

// The two plans as stacked cards. The homepage and /pricing both show this, so the facts match.
export function PricingPlans({
  heading: Heading = "h2",
  onDemo,
  onGoLive,
}: {
  heading?: "h2" | "h3";
  onDemo?: () => void;
  onGoLive?: () => void;
}) {
  const rehearsing = useOpenRehearsal();
  return (
    <div className="pricing-plans">
      <section className="pricing-plan">
        <Heading>Rehearsal</Heading>
        <p className="plan-price">Free</p>
        <ul>
          {rehearsalBenefits.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
        <Link className="btn secondary" href="/studio/new" onClick={onDemo}>
          Start a free rehearsal
        </Link>
      </section>
      <section className="pricing-plan wedding-plan">
        <Heading>Go live</Heading>
        <p className="plan-price">
          {editionPrice} <small>USD once per wedding</small>
        </p>
        <ul>
          {editionBenefits.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
        {/* Going live keeps a rehearsal's settings, so it starts from one. */}
        {rehearsing ? (
          <Link className="btn" href="/studio/rehearsal?go-live" onClick={onGoLive}>
            Go live: {editionPrice}
          </Link>
        ) : (
          <Link className="btn" href="/studio/new" onClick={onGoLive}>
            Start, then go live
          </Link>
        )}
        <p className="plan-note">
          {rehearsing
            ? "Your rehearsal and its settings carry over. You sign in, then pay."
            : "Set up a free rehearsal first. Everything in it carries over when you go live."}
        </p>
      </section>
    </div>
  );
}

// Whether this browser has a rehearsal that hasn't expired, so Go live can continue from it.
function useOpenRehearsal() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    get<RehearsalLink>(rehearsalKey)
      .then((link) => {
        if (active) setOpen(!!link && new Date(link.expiresAt) > new Date());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return open;
}
