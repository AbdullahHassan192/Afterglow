# Guestpaper

Collect guest photos by QR code, show approved photos on a live wall, customize a wedding newspaper and download the full photo archive.

## Run locally

Use Node.js 22.13 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [Guestpaper](http://127.0.0.1:3000). The homepage demo, sample newspaper and local wedding drafts work without Supabase. Two-device demo rooms, account-free rehearsals, and account saves need the Supabase settings below.

## Deploy the rehearsal on Vercel

Set the Guestpaper repository and production branch in Vercel. If the production branch is `main`, merging to it starts a production deployment. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY` for the deployed environment. Apply migrations to that same Supabase project through `20261215120000_presentation_settings.sql`. Add the server-only `GROQ_API_KEY` for AI features.

Create new QR cards from the Vercel production address. A card always points to the address where it was created. Guests must be able to reach that URL without Vercel Deployment Protection. The free rehearsal uses no Supabase sign-in, SMTP, or Stripe. Those services are needed when someone saves to an account or checks out.

## First visit

- Choose **Try the live demo**, pick a photo from Meher and Ali’s wedding, and keep or edit the caption. Choose **Send for review** and **Show on screen** to add the photo to the wall. Choose **See it in the newspaper** to try two designs with the same photo and caption. The walkthrough stays in the current tab and resets when closed.
- Choose **Make a sample newspaper** on the homepage to open the A4 editor without an account. Change the cover photo, choose a design, edit the title or a sample message, and set the questions and answer key for **Who’s more likely to…?**. The preview and download use the same PDF renderer as a real wedding.
- For a real network test choose **Try on two devices** and **Create sample QR code**. Leave the first tab open, open the guest link on another device and submit a story. Approve it in the original tab. The online newspaper and venue display refresh automatically. A separate editor credential stays in the initiating browser tab. Sample rooms expire after 24 hours. Creating another triggers a batch cleanup of expired rooms.

## Rehearse without an account

Choose **Create a wedding**, fill in the cover, then choose **Start free rehearsal**. The host controls stay in the browser where you started. The guest link, projector, and online newspaper work for 24 hours. Use your deployed address or a reachable address on the same local network for a phone QR code.

Open **Invitations & games** to print a QR card, edit the welcome and opening story, and write voting questions. Guests can send five photos and three notes per rehearsal. Approve photos and notes under **Review photos & notes**. See approved photos on the projector and in the online newspaper. Under **Newspaper & album**, you can preview and download an A4 PDF with notes and game results, or design the pages and draft stories with AI.

Choose **Get the wedding edition for $39** to sign in and keep the wedding before checkout. The live wedding uses a new QR code. The cover, opening and game questions carry over. Test votes and submissions stay with the rehearsal.

## Run a wedding

1. Choose **Create a wedding**, add two names and a date, then optionally customize the newspaper title, venue, cover, opening and welcome. **Preview** shows the cover on a phone. **Save wedding** asks for a host email. Open the link in the browser profile you started in. The code option is available with the mail configuration below.
2. **My weddings** lists weddings, active rehearsal status, pending counts and the unfinished local draft. Each browser profile and account has one new draft per origin. Clearing site data removes local changes. Only explicit saves upload the wedding. If somebody else saved a newer revision, open the saved version or save a copy.
3. Under **Invitations & games**, create a rehearsal link. Test it with a friend, print an A6 table card on A4, or download the QR image. A rehearsal accepts five submissions across photos and standalone messages. Pausing stops collection. Replacing the guest link leaves the reader and display in place. Replacing all links also revokes reviewer access. A reset permanently removes all rehearsal stories and replaces the links.
4. **Review photos & notes** shows the pending count and next submission. Choose **Show on screen** for a photo or **Approve for print** for a message. Approved messages are included in the PDF and stay out of the venue screen and online reader. Published photos can be pinned as the lead or taken off screen and out of the newspaper. Archived stories can return to pending. Owners can permanently delete an archived story. Declining and withdrawing alone retain the photo. Permanent deletion frees its storage slot. The private helper link grants review access, including pending photos. Moderators can change the projector layout, pause rotation and enable automatic approval. Only the host can change billing, edit the wedding, generate an account PDF or permanently delete photos.
5. **Projector** previews the live page and controls the layout. New guest rooms start in Photo gallery. The projector can enlarge the QR or manually step through a single-story rotation. Pausing holds the displayed story until it is removed or rotation resumes. Closed and full rooms show a reader QR. Private Realtime notices trigger a refresh. Polling covers missed notices. The last edition remains visible during a connection loss.
6. **Newspaper & album** shows approvals, unresolved stories and the lead selection. Preview the PDF and check every page before downloading. The most recent approval leads unless a story is pinned. Rehearsals carry a label. Changes do not alter previous downloads. Choose **Download photos (.zip)** for the full stored photo archive.

The QR uses the browser origin. A phone cannot reach another machine’s localhost. For phone testing, use a deployed HTTPS address or run `npm run dev -- --hostname 0.0.0.0` and open a reachable local address on the same Wi-Fi. Set the Auth allowlist before signing in on a new origin.

## Choose a design

In **Newspaper & album**, open **Preview PDF** to compare Broadsheet, Garden, City press, Rose album, Postcard, Gazette and Evening. The design, photo treatment and story spacing are saved in this browser per wedding. Broadsheet uses one lead and up to two briefs on the cover, with up to six short items on an inside page. Select **One story per page** for a dedicated page for each story. Black & white affects photographs, leaving accent inks in place. Evening uses a dark background and a portrait crop for short features. Check the proof before printing.

Under **Projector**, select Single story, Multi-story broadsheet, Cinema, Wedding album or Photo gallery. Changes apply to the existing display URL. Cinema and Wedding album follow single-story playback controls. Photo gallery rotates groups around the lead when there are more than three photos. Changes to the display leave the PDF design alone. The owner can adjust playback timing, advance or step back, and show the guest QR or an intermission beside a live preview.

**Arrange stories for print** sets the cover and running order in the PDF. Use **Who’s more likely to…?** to write up to six optional questions and choose the couple’s answers. The PDF includes a game page with a printed answer key. Use **Guest messages** to include or omit approved notes. Preferences are saved on this device. **Typography and ink** changes the heading style and accent color. **Customize table card** offers four print styles and editable wording. With a custom guest address, the QR points to that address. Rotating the invitation revokes the custom address.

Guests can rotate and zoom photos before submitting. The owner can download a ZIP of the current wedding’s stored photos, including private submissions. The archive prefers the uncropped copy for new submissions. Older submissions fall back to the stored version. Copies are re-encoded and resized as needed, with location metadata removed. Gallery mode includes published photographs. Guest and reader controls support English, Spanish, Italian and Urdu. Authors can write in their own language.

Set the server-only `GROQ_API_KEY` to enable headline suggestions and newspaper drafts. The default `GROQ_MODEL` is `openai/gpt-oss-20b`. `OPENAI_API_KEY` and `OPENAI_HEADLINE_MODEL` are supported when Groq is unset. Only a caption is sent when a guest requests a suggestion. Sample sessions and installations without a configured key use a caption-based suggestion.

## Guest privacy and storage

The public [Privacy page](http://localhost:3000/privacy) covers upload visibility, retention, and removal. [Help](http://localhost:3000/help) explains the guest and host workflows.

Guests need no account. Their browser stores the current draft or delivery receipt. After confirmed delivery, Guestpaper removes the local photo. A dropped response locks the submission for a safe retry. Choose **Clear this device** to remove the draft or receipt.

## Reception controls and newspaper editor

Apply the migrations through 20261215110000_live_checkout.sql for the account-free rehearsal, AI drafts and Stripe checkout. Review is the default. Automatic approval applies only to new photos. The gallery and broadsheet display up to 12 photos per slide. Single story, cinema and wedding album show one.

Under **Invitations & games**, hosts can write up to six questions and choose their answers. Guests can change a vote in the same browser. A new browser or cleared storage counts as another voter. The host sees totals in **Newspaper & album**.

Choose **Design each page** for an editable A4 layout. Save the layout on the current device. The editor refreshes photo links when it opens. Print the result with the browser's PDF option. The automatic template PDF uses a separate layout. The optional AI draft action uses the configured AI provider. It sends up to 24 approved photo headlines and captions per request and allows one request per room per minute.

The homepage demo keeps temporary photos in memory. The two-device QR demo uses a separate room with a 24-hour expiry.

The browser re-encodes photos to discard metadata. The upload handler validates size and format and re-encodes again. The server checks publication status for each reader photo. Approved content is visible to anyone with the link. Signed inbox image URLs can last five minutes after access changes. Saved events remain until the owner deletes them. Event deletion invalidates access and queues stored photos for removal. Failed storage removals retry on subsequent cleanup requests. Monitor `retired_photos` and schedule retries before public launch. Previously downloaded files cannot be revoked.

## Stripe checkout

The Wedding Edition costs US $39 once per wedding. Create a free rehearsal from a saved wedding and check the QR under **Invitations & games**. Then open **Projector**, check the preview, and choose **Go live for $39** beneath it. Stripe hosts the card form. Guestpaper creates the product and price as part of Checkout, so you can skip the Stripe product catalog. Use test keys and test cards during setup. To accept real payments, set `STRIPE_PAYMENT_MODE=live`, a live Stripe secret key, the signing secret for the live webhook, and your deployed HTTPS origin. Configure Supabase Auth email delivery and the deployed redirect URLs so new customers can sign in to keep their rehearsal.

Stripe sends a signed webhook after payment. Guestpaper also checks with Stripe when the host returns. The server verifies the paid session, its line item and the saved order before it opens the live room. Retrying checkout reuses the open session. Repeated confirmations use the same order. Activation opens new guest, reader and venue screen links, allows 200 submissions and unlocks the full A4 PDF. The saved wedding opening carries over. Rehearsal stories stay in the archive until the owner deletes the wedding.

### Set up Stripe for the first time

1. Create a [Stripe account](https://dashboard.stripe.com/register). In the account picker choose **Switch to sandbox**, then **Create sandbox**. Name it Guestpaper. You can test before activating Stripe for live payments. [Stripe sandbox setup](https://docs.stripe.com/sandboxes/dashboard/manage#create-a-sandbox)
2. In that sandbox, open **Developers** and **API keys**. Copy the secret key that starts with `sk_test_`. Set it as `STRIPE_SECRET_KEY` on your server. Keep it out of Git and chat. [Stripe API keys](https://docs.stripe.com/keys)
3. Apply [the Stripe checkout migration](supabase/migrations/20261213150000_stripe_checkout.sql) to the Supabase project that your test app uses. On an existing project with the earlier migrations applied, paste this migration into a new query in **SQL Editor** and run it. For a new project, follow the Supabase setup below first.

### Run a local test

1. Install the [Stripe CLI](https://docs.stripe.com/cli/install). Run `stripe login` and authorize the same sandbox as your API key.
2. Run this command and leave it open while you test.

   ```sh
   stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to http://127.0.0.1:3000/api/stripe/webhook
   ```

3. In `.env.local`, set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` to the `whsec_` value printed by that command, and `STRIPE_CHECKOUT_ORIGIN=http://127.0.0.1:3000`. Keep your existing Supabase values. Run `npm run dev` and use [http://127.0.0.1:3000](http://127.0.0.1:3000) for sign-in and checkout.

For a local test without a Stripe account, run `stripe sandbox create --email YOUR_EMAIL` with a signed-out CLI and use the returned `rkcs_test_` key. The CLI saves the sandbox so you can run the same listener command. The sandbox expires after seven days unless you claim it. [Stripe temporary sandbox](https://docs.stripe.com/cli/sandbox)

### Connect a hosted test deployment

1. Deploy this branch to a test URL. Use a Supabase project with the checkout migration and allow the test URL in Supabase Auth. Use a stable HTTPS address that Stripe can reach without a hosting login.
2. In the same Stripe sandbox, go to [Workbench Webhooks](https://dashboard.stripe.com/webhooks). Choose **Create an event destination**, **Your account**, and **Snapshot**. Select `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Choose **Webhook endpoint** and enter your app's HTTPS URL with `/api/stripe/webhook` at the end. Reveal its signing secret. [Stripe webhook setup](https://docs.stripe.com/webhooks#set-up-your-endpoint)
3. Add the sandbox key as `STRIPE_SECRET_KEY` and this endpoint's signing secret as `STRIPE_WEBHOOK_SECRET` in your hosting dashboard. Set `STRIPE_CHECKOUT_ORIGIN` to the app's HTTPS origin, without a path. Redeploy so the app picks up the variables. The hosted endpoint and the local Stripe CLI listener have separate signing secrets.

### Verify a test purchase

1. Sign in, save a wedding, and create a rehearsal link. Open **Newspaper & album** and check that the PDF has a rehearsal watermark.
2. Open the rehearsal **Projector** and choose **Go live for $39**, then **Continue to Stripe**. Use the back link in Stripe Checkout. Check that the draft and rehearsal are still available. Open checkout again.
3. Use `4242 4242 4242 4242`, any future expiry, any three-digit security code, and `90210` if Stripe asks for a postal code. Use `4000 0000 0000 0002` to try a declined card. [Stripe test cards](https://docs.stripe.com/testing#cards)
4. After a successful test, open **Invitations & games** and check that the guest address is new and the studio shows 200 submissions available. Open the live venue screen and download the full PDF. The old rehearsal link should be closed. Refresh the studio and check that the same live links are still available.
5. On the hosted test deployment, check for a successful delivery in Workbench. Resend the same event and check that the live links stay the same.

## Configure a new Supabase project

1. Apply every migration in [supabase/migrations](supabase/migrations) in filename order. Keep Realtime enabled.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project Connect panel. Set `SUPABASE_SECRET_KEY` using the project's secret API key. Next.js uses the secret on the server for guest submissions and demo links. Keep it out of browser code, Git and screenshots.
3. Enable email sign-in and new user registration. In Auth URL Configuration, set the site URL to `http://127.0.0.1:3000/studio`. Allow both `/studio` and `/studio/*` on that origin. Repeat for `http://localhost:3000` if you use it. Add your deployed origin before sharing the app.
4. Keep `NEXT_PUBLIC_AUTH_METHOD=link` for the default email template. Restart Next.js after changing the environment. Rebuild before deploying.

[Supabase's default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and limits delivery to two emails per hour. Use the address associated with your Supabase team. To accept public sign-ins, connect a custom SMTP provider. For [email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless), change the Magic Link template to include `{{ .Token }}`, set `NEXT_PUBLIC_AUTH_METHOD=code` and rebuild.

## Connect PostHog

Usage analytics is optional. Apply the analytics migration, connect a staging project and run one sample wedding before enabling production. The guide includes the event delivery checks, dashboard queries and local test command. [PostHog setup](docs/posthog.md)

## Verify the app

Run `npm run typecheck`, `npm test` and `npm run build`. PGlite runs the migrations against local fixtures, including an isolated activation, quota boundary and deletion. Run `npx playwright install chromium` or set `TEST_BROWSER=chrome` for installed Chrome.

For isolated Playwright tests, stop any development server in this checkout and run `npm run test:e2e`. The local test server uses mock credentials. Set `TEST_AUTH=code` to test the email code flow. The host tests intercept mail and storage requests. They do not verify mail delivery.

For hosted checks, start the configured app, set `TEST_LIVE=1` and `TEST_URL` to its address, then run `npm run test:e2e -- --workers=2`. The tests create temporary sample rooms in that project. They exercise real guest uploads, approval, photo withdrawal, offline recovery, capacity, PNG and PDF downloads. Projector geometry and hold behavior use a controlled long-story response.

To check the full host and helper flow against a configured local app, also set `TEST_RECEPTION=1`. This opt-in test creates a temporary confirmed user in the Supabase project from `.env.local`, signs in without sending mail, exercises a rehearsal, then deletes its data and temporary account.

Before inviting real guests, test public host email delivery, the connected checkout and cancellation flow, physical camera and share sheets, printed QR readability, projector distance and full-size PDF generation on the intended hosting plan.
