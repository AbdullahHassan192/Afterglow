# Guestpaper

Collect guest photos and headlines, review them in the inbox, and publish a wedding newspaper for phones, venue screens and print.

## Run locally

Use Node.js 22.13 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [Guestpaper](http://127.0.0.1:3000). The personal cover editor, host editor, local drafts and PNG downloads work without Supabase. Demo submissions, account sign-in and remote saves need the settings below.

## First visit

- Choose **Try a guest story** or select a photograph from Lahore, Brooklyn or Tuscany. Change the headline and download a 1080 × 1350 front page. Choose **Send to sample inbox**, then **Approve and publish** to try both roles on one device. This walkthrough stays in memory. Closing it discards its changes.
- Open the folded newspaper or any of the three sample edition links for a two-page A4 PDF. These are generated at build time from the fictional weddings and AI-generated sample photography.
- For a real network test choose **Try on two devices** and **Create sample QR code**. Leave the first tab open, open the guest link on another device and submit a story. Approve it in the original tab. The online newspaper and venue display refresh automatically. A separate editor credential stays in the initiating browser tab. Sample rooms expire after 24 hours. Creating another triggers a batch cleanup of expired rooms.

## Run a wedding

1. Choose **Create a wedding**, add two names and a date, then optionally customize the newspaper title, venue, cover, opening and welcome. **Preview** shows the cover on a phone. **Save wedding** asks for a host email. Open the link in the browser profile you started in. The code option is available with the mail configuration below.
2. **My weddings** lists weddings, active rehearsal status, pending counts and the unfinished local draft. Each browser profile and account has one new draft per origin. Clearing site data removes local changes. Only explicit saves upload the wedding. If somebody else saved a newer revision, open the saved version or save a copy.
3. Under **Invitations**, create a rehearsal link. Test it with a friend, print an A6 table card on A4, or download the QR image. A rehearsal accepts five submissions. Pausing stops collection. Replacing the guest link leaves the reader and display in place. Replacing all links also revokes reviewer access. A reset permanently removes all rehearsal stories and replaces the links.
4. **Story inbox** is the approval queue. Edit the text, approve, skip or decline. Published stories can be pinned as the lead or withdrawn. Archived stories can return to pending. Owners can permanently delete an archived story. Declining and withdrawing alone retain the photo. Permanent deletion frees its storage slot. The private helper link grants review access, including pending photos. It cannot change billing, settings or the venue layout, generate an account PDF or permanently delete photos.
5. **Venue screen** previews the live page and controls the layout. The projector can enlarge the QR or manually step through a single-story rotation. Pausing holds the displayed story until it is removed or rotation resumes. Closed and full rooms show a reader QR. Private Realtime notices trigger a refresh. Polling covers missed notices. The last edition remains visible during a connection loss.
6. **Print & share** shows approvals, unresolved stories and the lead selection. Preview the PDF and check every page before downloading. The most recent approval leads unless a story is pinned. Rehearsals carry a label. Changes do not alter previous downloads.

The QR uses the browser origin. A phone cannot reach another machine’s localhost. For phone testing, use a deployed HTTPS address or run `npm run dev -- --hostname 0.0.0.0` and open a reachable local address on the same Wi-Fi. Set the Auth allowlist before signing in on a new origin.

## Choose a design

In **Print & share**, open **Preview PDF** to compare Broadsheet, Garden, City press, Rose album, Postcard, Gazette and Evening. The design, photo treatment and story spacing are saved in this browser per wedding. The first story occupies the cover. Select **One story per page** to give each remaining story its own page. Black & white affects photographs, leaving accent inks in place. Evening uses a dark background and a portrait crop for short features. Check the proof before printing.

Under **Venue screen**, select Single story, Multi-story broadsheet, Cinema, Wedding album or Photo gallery. Changes apply to the existing display URL. Cinema and Wedding album follow single-story playback controls. Photo gallery rotates groups around the lead when there are more than four items. Changes to the display leave the PDF design alone. The owner can adjust playback timing, advance or step back, and show the guest QR or an intermission beside a live preview.

**Arrange stories for print** sets the cover and running order in the PDF. Preferences are saved on this device. **Typography and ink** changes the heading style and accent color. **Customize table card** offers four print styles and editable wording. With a custom guest address, the QR points to that address. Rotating the invitation revokes the custom address.

Guests can rotate and zoom photos before submitting. The owner can download a ZIP of the current wedding’s stored photos, including private submissions. The archive prefers the uncropped copy for new submissions. Older submissions fall back to the stored version. Copies are re-encoded and resized as needed, with location metadata removed. Gallery mode includes published photographs. Guest and reader controls support English, Spanish, Italian and Urdu. Authors can write in their own language.

Set the server-only `OPENAI_API_KEY` and optionally `OPENAI_HEADLINE_MODEL` to enable AI suggestions on active wedding invitations. Only a caption is sent when a guest requests a suggestion. Sample sessions and installations without a configured key use a caption-based suggestion.

## Guest privacy and storage

Guests need no account. The current draft and up to five previous sent covers are kept in IndexedDB on the guest device. Use **Photos on this device** to clear them on shared devices. Reopening a guest link in the same browser restores the draft. A lost send response locks that version for an idempotent retry. The original guest cover stays local even after editorial changes.

The browser re-encodes photos to discard metadata. The upload handler validates size and format and re-encodes again. The server checks publication status for each reader photo. Approved content is visible to anyone with the link. Signed inbox image URLs can last five minutes after access changes. Saved events remain until the owner deletes them. Event deletion invalidates access and queues stored photos for removal. Failed storage removals retry on subsequent cleanup requests. Monitor `retired_photos` and schedule retries before public launch. Previously downloaded files cannot be revoked.

## Wedding Edition and checkout

`/checkout` is a price and order preview only. It never collects payment or grants access. The proposed price is US $39 per wedding. No payment provider or webhook is connected.

A future server handler must verify the provider signature, paid state, product, amount, currency, owner and wedding against a server-created order. Only then use the service role to call `activate_wedding_edition(p_wedding, p_owner, p_reference)` with the stable processor order ID. Never trust the browser return URL as payment confirmation. The private order reference prevents repeat activation and reuse on another wedding. The transaction archives the rehearsal, disables its links and creates an independent live room with a limit of 200 submitted stories. The saved wedding opening carries over. Archived rehearsal files remain until wedding deletion. The order reference survives wedding deletion to prevent replay. No checkout endpoint currently calls this function.

## Configure a new Supabase project

1. Apply every migration in [supabase/migrations](supabase/migrations) in filename order. Keep Realtime enabled.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project Connect panel. Set `SUPABASE_SECRET_KEY` using the project's secret API key. Next.js uses the secret on the server for guest submissions and demo links. Keep it out of browser code, Git and screenshots.
3. Enable email sign-in and new user registration. In Auth URL Configuration, set the site URL to `http://127.0.0.1:3000/studio`. Allow both `/studio` and `/studio/*` on that origin. Repeat for `http://localhost:3000` if you use it. Add your deployed origin before sharing the app.
4. Keep `NEXT_PUBLIC_AUTH_METHOD=link` for the default email template. Restart Next.js after changing the environment. Rebuild before deploying.

[Supabase's default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and limits delivery to two emails per hour. Use the address associated with your Supabase team. To accept public sign-ins, connect a custom SMTP provider. For [email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless), change the Magic Link template to include `{{ .Token }}`, set `NEXT_PUBLIC_AUTH_METHOD=code` and rebuild.

## Verify the app

Run `npm run typecheck`, `npm test` and `npm run build`. PGlite runs the migrations against local fixtures, including an isolated activation, quota boundary and deletion. Run `npx playwright install chromium` or set `TEST_BROWSER=chrome` for installed Chrome.

For isolated Playwright tests, stop any development server in this checkout and run `npm run test:e2e`. The local test server uses mock credentials. Set `TEST_AUTH=code` to test the email code flow. The host tests intercept mail and storage requests. They do not verify mail delivery.

For hosted checks, start the configured app, set `TEST_LIVE=1` and `TEST_URL` to its address, then run `npm run test:e2e -- --workers=2`. The tests create temporary sample rooms in that project. They exercise real guest uploads, approval, photo withdrawal, offline recovery, capacity, PNG and PDF downloads. Projector geometry and hold behavior use a controlled long-story response.

To check the full host and helper flow against a configured local app, also set `TEST_RECEPTION=1`. This opt-in test creates a temporary confirmed user in the Supabase project from `.env.local`, signs in without sending mail, exercises a rehearsal, then deletes its data and temporary account.

Before inviting real guests, test public host email delivery, the connected checkout and cancellation flow, physical camera and share sheets, printed QR readability, projector distance and full-size PDF generation on the intended hosting plan.
