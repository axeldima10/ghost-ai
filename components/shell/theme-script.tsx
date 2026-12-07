"use client"

import { useLayoutEffect } from "react"

import { reapplyStoredTheme, THEME_SCRIPT } from "@/lib/theme"

/**
 * Applies the stored theme before the first paint. Rendered in <head> by the
 * root layout. The script is `text/javascript` in the server HTML and
 * `text/plain` on the client, so React does not warn about rendering a
 * script (pattern from the Next.js "Preventing flash" guide).
 */
export function ThemeScript() {
  // React's dev remount resets <html> attributes; put the class back before
  // paint. A no-op in production.
  useLayoutEffect(() => {
    reapplyStoredTheme()
  }, [])

  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  )
}
