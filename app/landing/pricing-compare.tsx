import { editionPrice } from "../checkout/offer";
import { PricingPlans } from "../pricing/plans";

// The same plans as /pricing.
export function PricingCompare({ onDemo, onGoLive }: { onDemo: () => void; onGoLive: () => void }) {
  return (
    <section className="rate" aria-labelledby="rate-title">
      <div className="rate-head reveal">
        <h2 id="rate-title">Rehearse free. Go live for {editionPrice} per wedding.</h2>
        <p>Try every part of Afterglow with your own names first. <span className="phrase">Guests always take part for free.</span></p>
      </div>
      <div className="rate-plans reveal">
        <PricingPlans heading="h3" onDemo={onDemo} onGoLive={onGoLive} />
      </div>
    </section>
  );
}
