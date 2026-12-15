import Link from "next/link";
import { analyticsConfigured } from "../analytics/events";
import { SitePage } from "../site-chrome";

export const metadata = { title: "Privacy | Guestpaper", description: "How Guestpaper handles guest photos, messages, and wedding data." };

export default function PrivacyPage() {
  return (
    <SitePage active="/privacy">
      <header className="site-intro">
        <h1>Privacy</h1>
        <p>How Guestpaper handles photos, messages, and wedding details.</p>
      </header>
      <div className="site-prose">
        <section>
          <h2>What Guestpaper stores</h2>
          <p>Guests can submit photos, captions, and standalone messages without an account. A name is optional. Guestpaper re-encodes photos to remove embedded metadata, including location tags. An adjusted photo may also have an uncropped copy for the host’s photo archive.</p>
          <p>When a host saves a wedding, Guestpaper stores the account email used for sign-in and the wedding details they provide, including names, date, venue, text, and any cover photo. Guestpaper uses Supabase for sign-in, database storage, and file storage. <a className="link" href="https://supabase.com/privacy">Supabase privacy information</a></p>
        </section>
        <section>
          <h2>Who can see a photo or note</h2>
          <p>The host and anyone with the private reviewer link can see photos and notes waiting for review. If automatic approval is on, new photos appear on the projector and in the online newspaper immediately. Anyone with the projector or online newspaper link can see the photos approved for that wedding. Keep reviewer and viewing links within the group you intend to share with.</p>
          <p>Approved notes can appear in the printed newspaper. The host can download every stored guest photo, including ones that were declined or taken off the projector.</p>
        </section>
        <section id="remove">
          <h2>Retention and removal</h2>
          <ul>
            <li>Rehearsal links expire after 24 hours. Starting a rehearsal also starts cleanup of expired rehearsals and uploads.</li>
            <li>Saved wedding data stays in the host’s account until deleted. Changing links, declining a photo or note, or removing it from the projector leaves the stored copy in place.</li>
            <li>To remove your photo or note, ask the host to open it under <strong>Reception</strong> and choose <strong>Delete permanently</strong>. Hosts can also reset a rehearsal or delete a whole wedding from <Link className="link" href="/studio">My weddings</Link>.</li>
            <li>Deleting a photo queues its file for removal. Storage cleanup may retry later. An inbox image link already issued can remain usable for up to five minutes. Downloaded PDFs, photos, and printed copies stay with their recipients.</li>
          </ul>
        </section>
        <section>
          <h2>On this device</h2>
          <p>Your browser keeps your current guest draft or receipt. Clear your browser’s site data to remove those copies. This leaves the host’s submitted copy in place. Table card settings and the rehearsal checklist also use browser storage. Games use a random identifier in your browser to let you change a vote. Guestpaper stores the votes with the wedding and shows totals to the couple.</p>
        </section>
        <section>
          <h2>Checkout and optional features</h2>
          <p>Stripe hosts checkout and receives the card details entered there. Guestpaper keeps a checkout record for the wedding and uses Stripe’s confirmation to take the wedding live. <a className="link" href="https://stripe.com/privacy">Stripe privacy information</a></p>
          <p>If a host requests AI drafts, Guestpaper sends approved headlines and captions to Groq, or to OpenAI if configured. If headline suggestions are enabled and you request one, Guestpaper sends your caption text to the same provider to generate the suggestion. The photo and standalone guest messages aren’t sent for this feature. <a className="link" href="https://developers.openai.com/api/docs/guides/your-data">OpenAI API data controls</a>. <a className="link" href="https://console.groq.com/docs/your-data">Groq data controls</a></p>
          <p>If usage analytics is available and you opt in, Guestpaper sends interaction events and identifiers to PostHog. A signed-in host’s usage can be linked to their account ID. Guestpaper keeps photos, captions, messages, and private links out of these events. You can turn off future collection in the same browser. <a className="link" href="https://posthog.com/privacy">PostHog privacy information</a></p>
          {analyticsConfigured && <p><a className="link" href="#usage-analytics">Manage usage analytics</a></p>}
        </section>
        <section>
          <h2>Your data after the wedding</h2>
          <p>Hosts can download every stored photo under <strong>Reception</strong> and delete a wedding at any time. To close your account, or to ask what we hold about you, <Link className="link" href="/contact">contact us</Link>. Our <Link className="link" href="/terms">terms</Link> explain how photos and notes may be used.</p>
        </section>
        <Link className="link" href="/help">Get help with your wedding</Link>
      </div>
    </SitePage>
  );
}
