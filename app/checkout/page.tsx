import Link from "next/link";
import { Brand } from "../brand";
import { isUUID } from "../guest/shared";
import { editionBenefits, editionPrice } from "./offer";
import Purchase from "./purchase";
import "./order.css";

export const metadata = { title: "Wedding Edition | Guestpaper", robots: { index: false }, referrer: "no-referrer" };

export default async function Checkout({ searchParams }: { searchParams: Promise<{ wedding?: string; result?: string }> }) {
  const { wedding, result } = await searchParams;
  return (
    <main className="order">
      <Brand className="order-brand" />
      <div className="order-sheet">
        <h1>Wedding Edition</h1>
        <p>One payment for your wedding. Guests take part for free.</p>
        <ul>{editionBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
        <p>Your rehearsal submissions stay in the rehearsal archive. Share the new QR code with your wedding guests.</p>
        <div>
          <strong>One-time total</strong>
          <strong>US {editionPrice}</strong>
        </div>
        <p>Test checkout. You won’t be charged.</p>
        {isUUID(wedding) ? <Purchase key={wedding} weddingId={wedding} result={result} /> : <>
          <p>Start with a free rehearsal. Open checkout from your wedding’s venue preview when you’re ready to go live.</p>
          <Link href="/studio/new" className="btn red">Start a rehearsal</Link>
          <Link href="/pricing" className="btn">Back to pricing</Link>
        </>}
      </div>
    </main>
  );
}
