# Guestpaper

Turn a wedding photograph and the story behind it into a newspaper front page.

## Run locally

Use Node.js 22 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No API keys are needed. Run `npm run build` for a production build and `npm run typecheck` to check TypeScript.

## Try the first version

1. Open a sample story from Lahore, Brooklyn or Tuscany. Switch between the couple and guest photographs.
2. Choose **Use my photo** to try a JPEG, PNG or WebP image up to 15 MB. Adjust the crop, headline, caption and byline.
3. Select **Save my front page** and check that the 1080 × 1350 PNG matches the preview.
4. Use **Create your paper** to try your own names, date and location.

Photos and edits remain in the browser. Closing the editor resets the draft. The weddings and stories are fictional and the sample photography is AI-generated. The price is a preview. Event sharing, moderation, payments and multi-page PDF publishing are planned.

## Code guide

- [Homepage](app/page.tsx) and [styles](app/globals.css) implement the Classic Broadsheet design.
- [Sample editions](app/editions.ts) associate each story with its wedding.
- [Cover studio](app/cover-studio.tsx) manages local photo selection and editing.
- [Canvas renderer](app/cover.ts) draws the artwork shared by the preview and PNG download.
