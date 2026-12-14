import Link from "next/link";
import { SitePage } from "../site-chrome";

export const metadata = { title: "Help | Guestpaper", description: "Get help with guest links, rehearsals, the venue screen, and printing your wedding newspaper." };

export default function HelpPage() {
  return (
    <SitePage active="/help">
      <header className="site-intro">
        <h1>Help</h1>
        <p>Find your guest link, get the venue screen ready, and print your newspaper.</p>
      </header>
      <div className="site-prose">
        <section>
          <h2>For guests</h2>
          <p>Scan the couple’s QR code or open their link in a browser. You can send a photo or leave a message without signing in. If the link says it’s closed, ask the couple for the current one.</p>
          <p>If delivery is interrupted, reconnect and use the retry button in the same tab. To ask for a photo or message to be removed, contact the couple. <Link className="link" href="/privacy#remove">See how removal works</Link></p>
        </section>
        <section>
          <h2>Joining your wedding studio</h2>
          <p>Open the sign-in link on the same browser profile you used to request it. If the link has expired, request a fresh one. <Link className="link" href="/studio">Open My weddings</Link></p>
        </section>
        <section>
          <h2>Rehearsing with a phone and a screen</h2>
          <p>Choose <strong>Start free rehearsal</strong> in the wedding editor. Open <strong>Invitations &amp; games</strong> to find your QR code. Scan it, send a photo, then approve it under <strong>Review photos &amp; notes</strong>. Open <strong>Projector</strong> to see the photo on screen.</p>
          <p>A QR code pointing to localhost works only on the computer running Guestpaper. To test with a phone, use the deployed address or a reachable address on the same local network. <Link className="link" href="/demo">Try the demo first</Link></p>
        </section>
        <section>
          <h2>Games and the projector</h2>
          <p>Under Invitations &amp; games, add a question and choose your answer. Guests vote on their phones. You can see the totals in your private collection.</p>
          <p>In Projector, choose a layout and slide duration. Photo gallery and Multi-story broadsheet let you choose up to 12 photos per slide. Turn on automatic approval only if you want new photos to appear without review.</p>
        </section>
        <section>
          <h2>Going live and printing</h2>
          <p>Choose Design each page to arrange your own issue. Save your layout in this browser, then choose Print or save PDF. Use A4 paper and turn off browser headers and footers.</p>
          <p>Choose <strong>Get the wedding edition for $39</strong> from your free rehearsal, then sign in to keep the wedding for checkout. After checkout, use the new live QR in <strong>Invitations &amp; games</strong>. If checkout is still confirming, use <strong>Check again</strong> on the checkout page. <Link className="link" href="/pricing">See what the Wedding Edition includes</Link></p>
          <p>Open <strong>Newspaper &amp; album</strong> to preview and download the A4 PDF, or download the stored photos as a ZIP. Print the PDF on A4 at actual size, or send it to your print shop. <Link className="link" href="/examples">See sample editions</Link></p>
        </section>
      </div>
    </SitePage>
  );
}
