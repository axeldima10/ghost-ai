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

const publicRoutes = [signInUrl, signUpUrl]

/** True for the auth pages and anything under them (Clerk's catch-all steps). */
export function isPublicRoute(pathname: string): boolean {
  return publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}
