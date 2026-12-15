import Link from "next/link";
import { editionPrice, weddingEdition } from "../checkout/offer";
import { rehearsalLimit } from "../guest/shared";
import { demoHref } from "../site-chrome";

// The same facts as /pricing, side by side.
const rows: [string, React.ReactNode, React.ReactNode][] = [
  ["Price", "Free", <>{editionPrice} USD, once per wedding</>],
  ["Account", "None needed", "Sign in when you go live"],
  ["Photos & notes from guests", <>{rehearsalLimit} photos and 3 notes, plus sample content</>, <>Up to {weddingEdition.capacity}</>],
  ["Table card", "A rehearsal table card to test with", "A live guest link and printable table cards"],
  ["Projector", "A projector and guest game to test with", "A live projector for the reception"],
  ["Newspaper", "Customizable, with a rehearsal watermark", "Printable A4 without the watermark, and an online edition to share"],
  ["How long", "24 hours", "Stays in your account until you delete it"],
];

export function PricingCompare({ onDemo, onPrice }: { onDemo: () => void; onPrice: () => void }) {
  return (
    <section className="rate" aria-labelledby="rate-title">
      <div className="rate-head reveal">
        <h2 id="rate-title">Rehearse free. Go live for {editionPrice} per wedding.</h2>
        <p>Try every part of Guestpaper with your own names first. Guests always take part for free.</p>
      </div>
      <table className="compare reveal">
        <caption className="sr-only">Rehearsal compared with going live</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">Rehearsal <span>Free</span></th>
            <th scope="col" className="live">Go live <span>{editionPrice}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, free, live]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{free}</td>
              <td className="live">{live}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>
              <Link className="btn" href={demoHref} onClick={onDemo}>Try the demo</Link>
            </td>
            <td className="live">
              When you’re ready, choose <strong>Go live: {editionPrice}</strong> at the top of your rehearsal.{" "}
              <Link className="link" href="/pricing" onClick={onPrice}>See pricing</Link>
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
