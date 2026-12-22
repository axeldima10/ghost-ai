import { Suspense } from "react"
import type { Metadata } from "next"

import { AppProviders } from "@/components/shell/app-providers"

// The signed-in app and the auth pages stay out of search results.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

/**
 * Everything but the public home page: the app and the auth pages, with
 * Clerk and all the messages. The home page (`app/(landing)`) has lighter
 * providers of its own.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    // The locale comes from a cookie or Accept-Language (dynamic), so the
    // locale-aware providers render inside Suspense (Cache Components).
    <Suspense fallback={<div className="min-h-dvh bg-page" />}>
      <AppProviders>{children}</AppProviders>
    </Suspense>
  )
}
