# Afterglow

Collect guest photos by QR code, show approved photos on a live wall, customize a wedding newspaper and download the full photo archive.

## Run locally

Use Node.js 22.13 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [Afterglow](http://127.0.0.1:3000). The homepage demo, sample newspaper and local wedding drafts work without Supabase. Two-device demo rooms, account-free rehearsals, and account saves need the Supabase settings below.

## Deploy the rehearsal on Vercel

Set the Afterglow repository and production branch in Vercel. If the production branch is `main`, merging to it starts a production deployment. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY` for the deployed environment. Apply migrations to that same Supabase project through `20261215120000_presentation_settings.sql`. Add the server-only `GROQ_API_KEY` for AI features.

Create new QR cards from the Vercel production address. A card always points to the address where it was created. Guests must be able to reach that URL without Vercel Deployment Protection. The free rehearsal uses no Supabase sign-in, SMTP, or Stripe. Those services are needed when someone saves to an account or checks out.

## First visit

On the homepage, type both partners' names and choose **Start a rehearsal** (the same button elsewhere asks for the names on the next page). The rehearsal opens with sample photos, notes and game votes so the review queue, projector and newspaper already have content. A compact checklist under the studio tabs lists the steps: pick a table card design, send your own photo from a phone, approve it, watch it on the projector, then find it in the newspaper. **Show me** on any step points at the control to use. When every step is done, the checklist offers to remove the samples and go live.

## Rehearse without an account

The host controls stay in the browser where you started. The guest link, projector, and online newspaper work for 24 hours. Use your deployed address or a reachable address on the same local network for a phone QR code.

The studio's tabs follow the wedding day: **Details**, **Table card**, **Guest page** and **Game** to set it up; **Reception** and **Projector** for the party; **Newspaper** afterwards. On a wide screen they are one row; on a phone they wrap into two rows, the four setup tabs above the other three. Guests can send five photos and three notes per rehearsal; sample content does not count toward that limit.

Choose **Go live: $39** to sign in and keep the wedding before checkout. Sample content is hidden once payment is confirmed; the **Sample content** switch at the top of the studio brings it back while you finish your settings.

## Run a wedding

1. Start with **Start a rehearsal** (it's free), or sign in under **My weddings**. **Go live: $39** signs you in, keeps the rehearsal's settings and opens checkout. **My weddings** lists your weddings, an active rehearsal and pending counts.
2. **Details** holds the names, date, newspaper title, venue, opening story and cover photo. Signed-in weddings can move the cover's crop or remove it.
3. **Table card** shows the guest link and QR code. **Customize card** offers four print styles and editable wording; print it or download the QR image. Below the card, **Share without the card** copies a message with the guest link, or a morning-after reminder. Signed-in weddings can replace the guest link (the projector and newspaper links stay), replace every link (which also revokes reviewer access), pick a short guest address and share a private review link with a helper.
4. **Guest page** sets the welcome line, photo section title, thank-you message, theme and accent color, with a phone preview. **Game** holds up to six "Who's more likely to…?" questions and your answers, with the guests' votes shown as a separate bar under each question.
5. **Reception** holds the review list and the two submission settings: whether guests can send photos and notes, and whether new photos are approved automatically. **Approve** a photo to put it on the projector, or a note to put it in the newspaper. Approved notes go in the newspaper, not on the projector. The **All** filter lists every photo and note, and **Download photos (.zip)** sits beside the list. Published photos can be pinned as the lead or taken off screen. Declined items can return to pending, and owners can delete them for good. **Projector** shows the big-screen view: the **Slideshow** row pauses, steps and times the rotation for every layout, then choose a layout and open **More projector options** for photos per slide, the custom layout and the guest QR or intermission scenes.
6. **Newspaper** lays out pages from approved photos, notes and game results. Edit any page; changes save to the server as you go. **Re-arrange automatically** rebuilds the pages, and **Draft new pages with AI** writes new ones. Print with the browser's PDF option (A4, headers and footers off, margins None). Rehearsal pages carry a watermark. **Copy newspaper link** shares the online newspaper.

The QR uses the browser origin. A phone cannot reach another machine’s localhost. For phone testing, use a deployed HTTPS address or run `npm run dev -- --hostname 0.0.0.0` and open a reachable local address on the same Wi-Fi. Set the Auth allowlist before signing in on a new origin.

## Choose a design

Under **Projector**, select Single story, Multi-story broadsheet, Cinema, Wedding album or Photo gallery. Changes apply to the existing projector link. Cinema and Wedding album follow single-story playback controls. Photo gallery rotates groups around the lead when there are more than three photos. The owner can adjust playback timing, advance or step back, and show the guest QR or an intermission beside a live preview.

In the newspaper editor, each page has a layout (Lead story, Columns, Rows or Photo grid), and the newspaper has a format (Classic broadsheet, Wedding archive, City desk or Evening edition). Photos can be cropped, resized and hidden per page. The game results print on the last page.

Guests can rotate and zoom photos before submitting. The owner can download a ZIP of the current wedding’s stored photos, including private submissions. The archive prefers the uncropped copy for new submissions. Older submissions fall back to the stored version. Copies are re-encoded and resized as needed, with location metadata removed. Gallery mode includes published photographs. Guest and reader controls support English, Spanish, Italian and Urdu. Authors can write in their own language.

Set the server-only `GROQ_API_KEY` to enable headline suggestions and newspaper drafts. The default `GROQ_MODEL` is `openai/gpt-oss-20b`. `OPENAI_API_KEY` and `OPENAI_HEADLINE_MODEL` are supported when Groq is unset. Only a caption is sent when a guest requests a suggestion. Sample sessions and installations without a configured key use a caption-based suggestion.

## Guest privacy and storage

The public [Privacy page](http://localhost:3000/privacy) covers upload visibility, retention, and removal. [Help](http://localhost:3000/help) explains the guest and host workflows.

Guests need no account. Their browser stores the current draft or delivery receipt. After confirmed delivery, Afterglow removes the local photo. A dropped response locks the submission for a safe retry. Choose **Clear this device** to remove the draft or receipt.

## Reception controls and newspaper editor

Apply every migration in `supabase/migrations` (through 20261218100000_newspaper_layouts.sql) for the rehearsal, sample content, AI drafts, Stripe checkout and saved newspaper layouts. Review is the default. Automatic approval applies only to new photos. The gallery and broadsheet display up to 12 photos per slide. Single story, cinema and wedding album show one.

Under **Game**, hosts can write up to six questions and choose their answers. Guests can change a vote in the same browser. A new browser or cleared storage counts as another voter. Totals appear in the studio and on the newspaper's results page.

The newspaper layout is saved per wedding in `newspaper_layouts` (migration 20261218100000). The editor refreshes photo links when it opens. The optional AI draft action uses the configured AI provider. It sends up to 24 approved photo headlines and captions per request and allows one request per room per minute.

The browser re-encodes photos to discard metadata. The upload handler validates size and format and re-encodes again. The server checks publication status for each reader photo. Approved content is visible to anyone with the link. Signed inbox image URLs can last five minutes after access changes. Saved events remain until the owner deletes them. Event deletion invalidates access and queues stored photos for removal. Failed storage removals retry on subsequent cleanup requests. Monitor `retired_photos` and schedule retries before public launch. Previously downloaded files cannot be revoked.

## Stripe checkout

Going live costs US $39 once per wedding. Start a rehearsal, check the QR under **Table card**, then choose **Go live: $39** at the top of the studio. Stripe hosts the card form. Afterglow creates the product and price as part of Checkout, so you can skip the Stripe product catalog. Use test keys and test cards during setup. To accept real payments, set `STRIPE_PAYMENT_MODE=live`, a live Stripe secret key, the signing secret for the live webhook, and your deployed HTTPS origin. Configure Supabase Auth email delivery and the deployed redirect URLs so new customers can sign in to keep their rehearsal.

Stripe sends a signed webhook after payment. Afterglow also checks with Stripe when the host returns. The server verifies the paid session, its line item and the saved order before it opens the live room. Retrying checkout reuses the open session. Repeated confirmations use the same order. Activation opens new guest, reader and venue screen links, allows 200 submissions and unlocks the full A4 PDF. The saved wedding opening carries over. Rehearsal stories stay in the archive until the owner deletes the wedding.

### Set up Stripe for the first time

1. Create a [Stripe account](https://dashboard.stripe.com/register). In the account picker choose **Switch to sandbox**, then **Create sandbox**. Name it Afterglow. You can test before activating Stripe for live payments. [Stripe sandbox setup](https://docs.stripe.com/sandboxes/dashboard/manage#create-a-sandbox)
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

1. Start a rehearsal and sign in through **Go live: $39**. Open **Newspaper** and check that the pages carry a rehearsal watermark.
2. Open the rehearsal **Projector** and choose **Go live for $39**, then **Continue to Stripe**. Use the back link in Stripe Checkout. Check that the draft and rehearsal are still available. Open checkout again.
3. Use `4242 4242 4242 4242`, any future expiry, any three-digit security code, and `90210` if Stripe asks for a postal code. Use `4000 0000 0000 0002` to try a declined card. [Stripe test cards](https://docs.stripe.com/testing#cards)
4. After a successful test, open **Table card** and check that the guest address is new and the studio shows the wedding as Live. Open the projector and print the newspaper without a watermark. The old rehearsal link should be closed. Refresh the studio and check that the same live links are still available.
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
