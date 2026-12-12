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

Phase 2 ends at private rehearsal. QR submissions, moderation, the shared venue screen, checkout and print PDFs are later phases. The $39 price is a preview.

## Configure a new Supabase project

1. Run [the wedding migration](supabase/migrations/20261212190712_wedding_drafts.sql) once in the SQL editor of an empty project. It creates the weddings table, revision trigger, private cover bucket and access policies.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project Connect panel. The app uses only the publishable key. Keep management tokens, database passwords and secret keys out of the app.
3. Enable email sign-in and new user registration. In Auth URL Configuration, set the site URL to `http://127.0.0.1:3000/studio`. Allow both `/studio` and `/studio/*` on that origin. Repeat for `http://localhost:3000` if you use it. Add your deployed origin before sharing the app.
4. Keep `NEXT_PUBLIC_AUTH_METHOD=link` for the default email template. Restart Next.js after changing the environment. Rebuild before deploying.

[Supabase's default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and limits delivery to two emails per hour. Use the address associated with your Supabase team. To accept public sign-ins, connect a custom SMTP provider. For [email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless), change the Magic Link template to include `{{ .Token }}`, set `NEXT_PUBLIC_AUTH_METHOD=code` and rebuild.

The browser scales host photos to at most 2,200 pixels on the longest side and re-encodes them as JPEGs without location metadata. The private bucket accepts JPEGs up to 3 MB. Hosts can replace or remove a cover. The database checks ownership on every operation. It blocks edits to ownership, revision, paid access and submission status. A failed cleanup can leave an unreferenced private file. Set a retention and cleanup policy before using real weddings.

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
