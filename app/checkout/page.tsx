import Link from "next/link";
import { isUUID } from "../guest/shared";
import "./order.css";

export const metadata = { title: "Wedding Edition | Guestpaper", robots: { index: false } };

export default async function Checkout({ searchParams }: { searchParams: Promise<{ wedding?: string }> }) {
  const { wedding } = await searchParams;
  const back = isUUID(wedding) ? "/studio/" + wedding + "#print" : "/#pricing";
  return (
    <main className="order">
      <Link className="logo" href="/">
        Guestpaper
      </Link>
      <div className="order-sheet">
        <p>Checkout preview</p>
        <h1>Wedding Edition</h1>
        <p>One wedding, up to 200 guest submissions. Everyone can make a front page for free.</p>
        <ul>
          <li>A new guest link and printable QR cards</li>
          <li>A live venue screen and private newspaper link</li>
          <li>A downloadable A4 PDF without rehearsal labels</li>
        </ul>
        <div>
          <strong>One-time total</strong>
          <strong>US $39</strong>
        </div>
        <p>
          Checkout isn’t open yet. No payment will be taken. Your rehearsal and test stories stay separate from the
          wedding edition.
        </p>
        <Link href={back} className="btn">
          {isUUID(wedding) ? "Return to wedding" : "Back to pricing"}
        </Link>
      </div>
    </main>
  );
}
