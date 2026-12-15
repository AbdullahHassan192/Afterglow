import Link from "next/link";
import { editionPrice, weddingEdition } from "../checkout/offer";
import { rehearsalLimit } from "../guest/shared";

// Every answer here repeats what /help, /pricing and /privacy already say. Change those pages first.
const questions = [
  {
    q: "Do our guests need an app?",
    a: (
      <>
        No. Guests scan the QR code on their table card with their phone camera, or open your link in a browser. They
        can send a photo or leave a note without signing in, and a name is optional.
      </>
    ),
  },
  {
    q: "How does printing work?",
    a: (
      <>
        After the wedding, open <strong>After the wedding → Newspaper</strong>. We lay out the pages from your approved
        photos, notes and game results, and you can change anything. Choose <strong>Print or save PDF</strong>, pick A4,
        turn off headers and footers and set margins to None. A rehearsal newspaper carries a rehearsal watermark;
        going live removes it.
      </>
    ),
  },
  {
    q: "Who can see our guests’ photos?",
    a: (
      <>
        New photos & notes wait for you, or anyone you give the private reviewer link, to approve them. Only approved
        ones reach the projector and the online newspaper, unless you turn on automatic approval. We re-encode every
        photo to strip hidden metadata such as location tags. <Link className="link" href="/privacy">Read the privacy page</Link>
      </>
    ),
  },
  {
    q: "How many guests and photos can we have?",
    a: (
      <>
        Guests always take part for free. A rehearsal takes {rehearsalLimit} photos and three notes from guests, plus
        sample content to try. Going live opens your wedding to up to {weddingEdition.capacity} photos & notes from your
        guests.
      </>
    ),
  },
  {
    q: "What happens after the rehearsal?",
    a: (
      <>
        Your rehearsal stays open for 24 hours. When you’re ready, choose <strong>Go live: {editionPrice}</strong> at the
        top of your rehearsal and sign in to keep the wedding. After checkout, print your new table card from{" "}
        <strong>Before the wedding → Table card</strong>. <Link className="link" href="/help">More in Help</Link>
      </>
    ),
  },
];

export function Faq() {
  return (
    <section className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title" className="reveal">Questions couples ask</h2>
      <div className="faq-list reveal">
        {questions.map(({ q, a }) => (
          <details key={q} name="faq">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
