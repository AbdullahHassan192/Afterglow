import Link from "next/link";
import { isUUID } from "../guest/shared";
import { editionPrice } from "./offer";
import Purchase from "./purchase";
import "./order.css";

export const metadata = { title: "Wedding Edition | Guestpaper", robots: { index: false }, referrer: "no-referrer" };

export default async function Checkout({ searchParams }: { searchParams: Promise<{ wedding?: string; result?: string }> }) {
  const { wedding, result } = await searchParams;
  return (
    <main className="order">
      <Link className="logo" href="/">
        Guestpaper
      </Link>
      <div className="order-sheet">
        <p>Stripe test checkout</p>
        <h1>Wedding Edition</h1>
        <p>One wedding, up to 200 guest submissions. Everyone can make a front page for free.</p>
        <ul>
          <li>A new guest link and printable QR cards</li>
          <li>A live venue screen and private newspaper link</li>
          <li>A downloadable A4 PDF without rehearsal labels</li>
        </ul>
        <div>
          <strong>One-time total</strong>
          <strong>US {editionPrice}</strong>
        </div>
        <p>Use a Stripe test card. No money changes hands. Your rehearsal stories stay in the rehearsal.</p>
        {isUUID(wedding) ? <Purchase key={wedding} weddingId={wedding} result={result} /> : <>
          <p>Open checkout from a wedding you saved in the studio.</p>
          <Link href="/studio/new" className="btn red">Create a wedding</Link>
          <Link href="/#pricing" className="btn">Back to pricing</Link>
        </>}
      </div>
    </main>
  );
}
