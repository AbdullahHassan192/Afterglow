# Guestpaper

Collect guest photos and headlines, review them in the inbox, and publish a wedding newspaper for phones, venue screens and print.

## Run locally

Use Node.js 22.13 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [Guestpaper](http://127.0.0.1:3000). The personal cover editor, host editor, local drafts and PNG downloads work without Supabase. Demo submissions, account sign-in and remote saves need the settings below.

## Try the demo

1. Open a sample story from Lahore, Brooklyn or Tuscany and select **Start guest demo**.
2. Select **Open venue screen**. It starts with the demo wedding's opening story.
3. Open the guest page, choose a photo, and select **Send to the editors**. The inbox in the original tab shows the pending story.
4. Open the story and select **Approve and publish**. The venue screen and **Read the paper** update without a refresh. Try both layouts under **Screen**.

To try a PNG without connecting Supabase, expand **Try a personal cover** in the demo.

The sample weddings and stories are fictional. AI generated the sample photography. Closing the demo resets its edits.

## Create a wedding

1. Select **Create your paper**. Enter both names and a wedding date. The paper name follows the couple's names until you edit it.
2. Optionally add a venue, photo, opening story and editor's note. On phones, switch between **Edit paper** and **Preview**. The editor keeps a working copy in IndexedDB. Refresh to check recovery.
3. Select **Save paper**. Open the email link in the same browser and profile where you entered the wedding details. Guestpaper saves the draft after you sign in. If your mail app opens the link in a different browser, copy the address it opens and paste it into your original Guestpaper tab.
4. After you see **Paper saved to your account**, you can open it under **My papers**. **Try making a guest cover** opens a separate editor for a guest's photo and headline.
5. Open **My papers** on another device and sign in with the same email. Edit a paper and select **Save changes**. If someone saved a newer version, keep your edits in a separate paper or discard them.

The studio supports one new draft per site address, browser profile and signed-in account. For local development, stick to one address. `localhost` and `127.0.0.1` have separate draft storage. Unsigned drafts are visible to anyone using the same browser profile. Use **Discard local edits** before leaving a shared device. Clearing site data removes local edits. Only explicit saves reach Supabase.

## Try QR submissions

- **Demo.** Scan the QR code or select **Open guest page** after starting the demo. Each demo link is separate and expires after 24 hours. Opening a new demo also clears a batch of expired demos and photos.
- **Saved wedding.** Open a saved paper and select **Create rehearsal link** under **Guest submissions**. Share the QR code or link. The inbox checks for new submissions while the editor is open. You can pause submissions or replace the guest link. Replacing it keeps the stories and updates the QR on the open venue screen.
- **Guest page.** Guests can take or choose a photo and send their story without an account. The optional **Preview a personal cover** opens a PNG download. Guests can still download it while submissions are paused or full.

The QR code uses the address in your browser. A phone cannot use a QR code for `127.0.0.1` or `localhost`. Use a deployed address or run `npm run dev -- --hostname 0.0.0.0` and open the app at your computer's local network address on the same Wi-Fi. For host sign-in, add that studio URL to the Supabase redirect allowlist first.

## Publish the paper

Open a pending story in the **Inbox** to see the full photo. Edit the headline, caption or byline, then save the edits or select **Approve and publish**. **Decline** sends the story to **Archived**. To withdraw a story, open it under **Published** and select **Remove from paper**.

The venue screen opens in **Multi-story broadsheet**. The most recently approved story leads. In **Single story**, it rotates through published stories and the opening story every 12 seconds. Select **Pause rotation** in **Screen** to hold the current story. Both layouts keep the guest QR visible. The reader shows every approved story and works on phones. Anyone with one of the view links can see the saved opening story and approved submissions for that event.

Supabase Realtime sends private update notices. The reader and venue screen fetch the current approved edition after each notice and check periodically if the connection drops. The last edition stays visible while the connection returns. [Supabase Broadcast documentation](https://supabase.com/docs/guides/realtime/broadcast)

## Print the keepsake

Choose **Preview PDF** in the demo editor or below the cover preview of a saved wedding. Use **Previous** and **Next** to review the A4 pages, then choose **Download the edition**. The download matches the preview. Save wedding edits or finish moderating stories, then choose **Refresh preview** to include those changes.

The most recently approved story leads the cover. If the inbox has no approved stories yet, the cover uses the opening story or wedding names. The PDF adds inside pages for the remaining approved stories and preserves the selected crops. The studio uses the wedding saved to the host's account. Demo and rehearsal PDFs carry their edition label and can be downloaded without checkout. Guest and reader links open the web edition and cannot generate the PDF.

## Configure a new Supabase project

1. Apply the SQL in [supabase/migrations](supabase/migrations) in filename order. If guest submissions and demo expiry are already set up, apply [the live publishing migration](supabase/migrations/20261213090000_live_publishing.sql). Keep Realtime enabled so open editions receive immediate updates.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project Connect panel. Set `SUPABASE_SECRET_KEY` using the project's secret API key. Next.js uses the secret on the server for guest submissions and demo links. Keep it out of browser code, Git and screenshots.
3. Enable email sign-in and new user registration. In Auth URL Configuration, set the site URL to `http://127.0.0.1:3000/studio`. Allow both `/studio` and `/studio/*` on that origin. Repeat for `http://localhost:3000` if you use it. Add your deployed origin before sharing the app.
4. Keep `NEXT_PUBLIC_AUTH_METHOD=link` for the default email template. Restart Next.js after changing the environment. Rebuild before deploying.

[Supabase's default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and limits delivery to two emails per hour. Use the address associated with your Supabase team. To accept public sign-ins, connect a custom SMTP provider. For [email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless), change the Magic Link template to include `{{ .Token }}`, set `NEXT_PUBLIC_AUTH_METHOD=code` and rebuild.

The browser scales chosen photos and removes location metadata. The guest upload route checks the image, converts it to a JPEG and stores it in a private bucket. Only the wedding owner or the holder of a demo's separate editor key can open pending photos. Demo links and rehearsal links each accept up to five test stories. Rehearsal submissions stay in the project until an operator removes them.

## Verify the app

Run `npm run typecheck`, `npm test` and `npm run build`. The tests run the migration in PGlite with fixtures for Supabase roles, Auth and Storage.

For browser tests, install Chromium with `npx playwright install chromium`. Stop any existing Next.js development server for this checkout and run `npm run test:e2e`. Playwright starts a server on port 3100 with fake project settings and intercepts Supabase requests. Set `TEST_AUTH=code` to run the code flow. Set `TEST_BROWSER=chrome` to use installed Chrome. The tests never send mail. Check actual delivery separately with a team address.

To test hosted publishing and the PDF download, start the configured app and set `TEST_LIVE=1` and `TEST_URL` to its address. Run `npm run test:e2e -- e2e/live.spec.ts e2e/keepsake.spec.ts`. The publishing test uses separate browser profiles for the editor, a phone-sized guest and the projector. For a physical phone, open the app at a deployed or local network address, scan the guest QR and repeat the approval with the venue screen open.

## Code guide

- [Homepage](app/page.tsx) and [styles](app/globals.css) implement the Classic Broadsheet design.
- [Sample editions](app/editions.ts) associate each story with its wedding.
- [Cover studio](app/cover-studio.tsx) manages local photo selection and editing.
- [Canvas renderer](app/cover.ts) draws the artwork shared by the preview and PNG download.
- [Host editor](app/studio/editor.tsx) manages the wedding proof, recovery and rehearsal.
- [Host sign-in](app/studio/auth.tsx) and [Supabase access](app/studio/supabase.ts) load and save private weddings.
- [Inbox](app/guest/inbox.tsx) and [publication views](app/publication/view.tsx) provide moderation, the reader and the venue screen.
- [Keepsake document](app/keepsake/document.tsx) lays out the printable edition. [The PDF route](app/api/edition/route.ts) checks editor access and returns the same file used by the preview.
