import { clerkMiddleware } from "@clerk/nextjs/server"

import { isPublicRoute } from "@/lib/auth-routes"

// Protect everything except the public auth pages. Pages and handlers still
// check auth themselves (`auth.protect()`); this is the default gate.
export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request.nextUrl.pathname)) return

  const { isAuthenticated, redirectToSignIn } = await auth()
  if (!isAuthenticated) {
    return redirectToSignIn({ returnBackUrl: request.url })
  }
})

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
