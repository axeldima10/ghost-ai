import type { MetadataRoute } from "next"

import { siteUrl } from "@/lib/site-url"

/**
 * Only the home page is meant for search results. The app and the auth pages
 * say `noindex` themselves (`app/(app)/layout.tsx`): blocking them here would
 * keep crawlers from reading it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
