import Link from "next/link";
import { SiteHeader } from "../site-chrome";
import { isUUID } from "../guest/shared";
import { editionBenefits, editionPrice } from "./offer";
import { stripeSettings } from "./server";
import Purchase from "./purchase";
import "./order.css";

export const metadata = { title: "Go live | Guestpaper", robots: { index: false }, referrer: "no-referrer" };

export default async function Checkout({ searchParams }: { searchParams: Promise<{ wedding?: string; result?: string }> }) {
  const { wedding, result } = await searchParams;
  const settings = stripeSettings();
  return (
    <div className="shell site-shell">
    <SiteHeader active="/pricing" />
    <main className="order">
      <header className="order-head">
        <h1>Go live</h1>
        <p>One payment for your wedding. Guests take part for free.</p>
      </header>
      <section className="order-includes" aria-label="What going live includes">
        <ul>{editionBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
        <p>Your details, cover, opening story, game questions and newspaper carry over. Sample content is hidden when you go live. Print new table cards after checkout: the rehearsal QR code stops working.</p>
      </section>
      <div className="order-sheet">
        <div className="order-total">
          <strong>One-time total</strong>
          <strong>US {editionPrice}</strong>
        </div>
        {settings && !settings.live && <p className="order-test">Test checkout. You won&apos;t be charged.</p>}
        {isUUID(wedding) ? <Purchase key={wedding} weddingId={wedding} result={result} paymentMode={settings?.live ? "live" : "test"} /> : <>
          <p>Start with a free rehearsal. When you’re ready, choose <strong>Go live: {editionPrice}</strong> at the top of your wedding studio.</p>
          <Link href="/studio/new" className="btn">Start a rehearsal</Link>
          <Link href="/pricing" className="btn secondary">Back to pricing</Link>
        </>}
        <p className="order-fine">You can get a refund within 14 days if the wedding hasn’t happened. <Link href="/refunds">Refund policy</Link>, <Link href="/terms">terms</Link> and <Link href="/contact">contact</Link>.</p>
      </div>
    </main>
    </div>
  );
}
