// The public address of the site, for the sitemap, robots.txt and share previews.
// Set NEXT_PUBLIC_SITE_URL, or let Vercel's production address stand in for it.
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://127.0.0.1:3000")
).replace(/\/$/, "");
