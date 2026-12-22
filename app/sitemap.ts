import type { MetadataRoute } from "next"

import { siteUrl } from "@/lib/site-url"

/** The public pages: the home page, at one address for both languages. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl}/` }]
}
