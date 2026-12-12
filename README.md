# Guestpaper

Turn a wedding photograph and the story behind it into a newspaper front page.

## Run locally

Use Node.js 22 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [Guestpaper](http://127.0.0.1:3000). The demo, host editor, local drafts and PNG downloads work without Supabase. Account sign-in and remote saves need the settings below.

## Try the demo

1. Open a sample story from Lahore, Brooklyn or Tuscany. Switch between the couple and guest photographs.
2. Choose **Use my photo** to try a JPEG, PNG or WebP image up to 15 MB. Adjust the crop, headline, caption and byline.
3. Select **Save my front page** and check that the 1080 × 1350 PNG matches the preview.

The sample weddings and stories are fictional. AI generated the sample photography. Closing the demo resets its edits.

## Create a wedding

1. Select **Create your paper**. Enter both names and a wedding date. The paper name follows the couple's names until you edit it.
2. Optionally add a venue, photo, opening story and editor's note. On phones, switch between **Edit paper** and **Preview**. The editor keeps a working copy in IndexedDB. Refresh to check recovery.
3. Select **Save paper**. Open the email link in the same browser and profile where you entered the wedding details. Guestpaper saves the draft after you sign in. If your mail app opens the link in a different browser, copy the address it opens and paste it into your original Guestpaper tab.
4. After you see **Paper saved to your account**, you can open it under **My papers**. **Try making a guest cover** opens a separate editor for a guest's photo and headline.
5. Open **My papers** on another device and sign in with the same email. Edit a paper and select **Save changes**. If someone saved a newer version, keep your edits in a separate paper or discard them.

The studio supports one new draft per site address, browser profile and signed-in account. For local development, stick to one address. `localhost` and `127.0.0.1` have separate draft storage. Unsigned drafts are visible to anyone using the same browser profile. Use **Discard local edits** before leaving a shared device. Clearing site data removes local edits. Only explicit saves reach Supabase.

## Try QR submissions

- **Demo.** Open a sample wedding and select **Join from your phone**. Scan the QR code or select **Open guest page**. Pick a sample photo or upload your own. Send the story and check **Pending stories** in the original tab. Each demo link is separate and expires after 24 hours. Opening a new demo also clears a batch of expired demos and photos.
- **Saved wedding.** Open a saved paper and select **Create rehearsal link** under **Guest submissions**. Share the QR code or link. After a guest sends a story, select **Refresh** to see its photo and text. You can pause submissions or replace the link. Replacing it keeps the stories already received.
- **Guest page.** Guests can take or choose a photo and make a cover without an account. **Save my front page** downloads a PNG. **Send to the editors** uploads the photo and text for review. The guest can still download a cover if the link is paused or has received five stories.

The QR code uses the address in your browser. A phone cannot use a QR code for `127.0.0.1` or `localhost`. Use a deployed address or run `npm run dev -- --hostname 0.0.0.0` and open the app at your computer's local network address on the same Wi-Fi. For host sign-in, add that studio URL to the Supabase redirect allowlist first.

Phase 3 stops at pending stories. Moderation, the reader and the venue screen are Phase 4. Checkout and print PDFs come after that.

## Configure a new Supabase project

1. Apply the SQL in [supabase/migrations](supabase/migrations) in filename order. For a project with Phase 2 already applied, run the remaining guest submissions and demo expiry migrations.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project Connect panel. Set `SUPABASE_SECRET_KEY` using the project's secret API key. Next.js uses the secret on the server for guest submissions and demo links. Keep it out of browser code, Git and screenshots.
3. Enable email sign-in and new user registration. In Auth URL Configuration, set the site URL to `http://127.0.0.1:3000/studio`. Allow both `/studio` and `/studio/*` on that origin. Repeat for `http://localhost:3000` if you use it. Add your deployed origin before sharing the app.
4. Keep `NEXT_PUBLIC_AUTH_METHOD=link` for the default email template. Restart Next.js after changing the environment. Rebuild before deploying.

[Supabase's default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and limits delivery to two emails per hour. Use the address associated with your Supabase team. To accept public sign-ins, connect a custom SMTP provider. For [email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless), change the Magic Link template to include `{{ .Token }}`, set `NEXT_PUBLIC_AUTH_METHOD=code` and rebuild.

The browser scales chosen photos and removes location metadata. The guest upload route checks the image, converts it to a JPEG and stores it in a private bucket. Only the wedding owner or the holder of a demo's separate editor key can open pending photos. Demo links and rehearsal links each accept up to five test stories. Rehearsal submissions stay in the project until an operator removes them.

## Verify the app

Run `npm run typecheck`, `npm test` and `npm run build`. The tests run the migration in PGlite with fixtures for Supabase roles, Auth and Storage.

For browser tests, install Chromium with `npx playwright install chromium`. Stop any existing Next.js development server for this checkout and run `npm run test:e2e`. Playwright starts a server on port 3100 with fake project settings and intercepts Supabase requests. Set `TEST_AUTH=code` to run the code flow. Set `TEST_BROWSER=chrome` to use installed Chrome. The tests never send mail. Check actual delivery separately with a team address.

## Code guide

- [Homepage](app/page.tsx) and [styles](app/globals.css) implement the Classic Broadsheet design.
- [Sample editions](app/editions.ts) associate each story with its wedding.
- [Cover studio](app/cover-studio.tsx) manages local photo selection and editing.
- [Canvas renderer](app/cover.ts) draws the artwork shared by the preview and PNG download.
- [Host editor](app/studio/editor.tsx) manages the wedding proof, recovery and rehearsal.
- [Host sign-in](app/studio/auth.tsx) and [Supabase access](app/studio/supabase.ts) load and save private weddings.
