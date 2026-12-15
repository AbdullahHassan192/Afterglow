import Link from "next/link";
import { SitePage } from "../site-chrome";

export const metadata = { title: "Help | Guestpaper", description: "Get help with table cards, rehearsals, the projector and printing your wedding newspaper." };

export default function HelpPage() {
  return (
    <SitePage active="/help">
      <header className="site-intro">
        <h1>Help</h1>
        <p>Find your guest link, get the projector ready and print your newspaper.</p>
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
          <p>Choose <strong>Try the demo</strong>, type your names and choose <strong>Start my rehearsal</strong>. The checklist walks you through each step. Open <strong>Before the wedding → Table card</strong> to find your QR code. Scan it, send a photo, then approve it under <strong>During the reception</strong>. Choose <strong>Open projector</strong> to see the photo on screen.</p>
          <p>Open the guest page before printing your table cards. Guests can join by scanning the QR code or opening the link.</p>
        </section>
        <section>
          <h2>Games and the projector</h2>
          <p>Under <strong>Before the wedding → Game</strong>, add a question and choose your answer. Guests vote on their phones. You see the totals in the game and in your album, and the results go on the last page of your newspaper.</p>
          <p>Under <strong>During the reception</strong>, choose a projector layout and slide duration. <strong>More projector options</strong> sets photos per slide and a custom layout. Turn on automatic approval only if you want new photos to appear without review.</p>
        </section>
        <section>
          <h2>Going live and printing</h2>
          <p>Open <strong>After the wedding → Newspaper</strong>. We lay out the pages from your approved photos, notes and game results. Change anything you like: your changes save as you go. Choose <strong>Print or save PDF</strong>. The pages are set to A4 with no margins already. If your browser adds a date or web address to the pages, turn off Headers and footers in the print window. The same goes for table cards.</p>
          <p>Choose <strong>Go live: $39</strong> at the top of your rehearsal, then sign in to keep the wedding for checkout. After checkout, print the new table card from <strong>Before the wedding → Table card</strong>. If checkout is still confirming, use <strong>Check again</strong> on the checkout page. <Link className="link" href="/pricing">See what going live includes</Link></p>
          <p>Open <strong>After the wedding → Album</strong> to download every stored photo. <Link className="link" href="/examples">See example newspapers</Link></p>
        </section>
      </div>
    </SitePage>
  );
}
