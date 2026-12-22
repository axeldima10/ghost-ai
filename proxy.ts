import { clerkMiddleware } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

import { unauthorized } from "@/lib/api-response"
import { isApiRoute, isPublicRoute, LANDING_PATH } from "@/lib/auth-routes"
import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n/config"

// Protect everything except the home page and the auth pages. Pages and handlers still
// check auth themselves (`auth.protect()`); this is the default gate.
export default clerkMiddleware(
  async (auth, request) => {
    // The home page is prerendered once per language; the address stays `/`.
    if (request.nextUrl.pathname === LANDING_PATH) {
      const locale = resolveLocale(
        request.cookies.get(LOCALE_COOKIE)?.value,
        request.headers.get("accept-language"),
      )
      const url = request.nextUrl.clone()
      url.pathname = `/landing/${locale}`
      return NextResponse.rewrite(url)
    }
    if (isPublicRoute(request.nextUrl.pathname)) return

    const { isAuthenticated, redirectToSignIn } = await auth()
    if (!isAuthenticated) {
      // API clients get a 401, not a redirect to the sign-in page.
      if (isApiRoute(request.nextUrl.pathname)) return unauthorized()
      return redirectToSignIn({ returnBackUrl: request.url })
    }
  },
  // A development computer whose clock runs a few seconds late rejects fresh
  // session tokens ("not active yet") and answers 401. Tolerate it there
  // only: production keeps Clerk's strict default.
  process.env.NODE_ENV === "development" ? { clockSkewInMs: 60_000 } : {},
)

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
    // Clerk's proxied assets (automatic proxying in production).
    "/__clerk/(.*)",
  ],
}
