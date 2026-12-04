/**
 * Public auth routes, read from Clerk's own env vars
 * (NEXT_PUBLIC_CLERK_SIGN_IN_URL / NEXT_PUBLIC_CLERK_SIGN_UP_URL).
 * Every other route requires a signed-in user.
 */
function readRoute(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing environment variable ${name}`)
  }
  return value
}

export const signInUrl = readRoute(
  "NEXT_PUBLIC_CLERK_SIGN_IN_URL",
  process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL,
)

export const signUpUrl = readRoute(
  "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
  process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL,
)

// Clerk accepts a path or a full URL for these vars: match on the pathname.
function toPathname(url: string): string {
  const { pathname } = new URL(url, "http://localhost")
  return pathname.replace(/\/+$/, "") || "/"
}

const publicRoutes = [signInUrl, signUpUrl].map(toPathname)

/** True for route handlers under `/api`, which answer 401 instead of redirecting. */
export function isApiRoute(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/")
}

/** True for the auth pages and anything under them (Clerk's catch-all steps). */
export function isPublicRoute(pathname: string): boolean {
  return publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}
