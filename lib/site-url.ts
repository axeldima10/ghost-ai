/**
 * The site's public address, for the sitemap, `robots.txt` and link previews:
 * `NEXT_PUBLIC_SITE_URL` when set, else the production domain Vercel gives
 * every deployment, else the local server.
 */
export const siteUrl: string = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")
).replace(/\/+$/, "")
