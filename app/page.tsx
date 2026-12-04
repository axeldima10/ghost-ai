import { Suspense } from "react"

import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"

import { signInUrl } from "@/lib/auth-routes"

async function HomeRedirect(): Promise<never> {
  const { isAuthenticated } = await auth()
  redirect(isAuthenticated ? "/editor" : signInUrl)
}

export default function Home() {
  // auth() reads the request, so it runs inside Suspense (Cache Components).
  return (
    <Suspense>
      <HomeRedirect />
    </Suspense>
  )
}
