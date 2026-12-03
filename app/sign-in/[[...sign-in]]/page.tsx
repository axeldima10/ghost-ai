import { Suspense } from "react"

import { SignIn } from "@clerk/nextjs"

import { AuthLayout } from "@/components/auth/auth-layout"

export default function SignInPage() {
  return (
    <AuthLayout>
      {/* Catch-all Clerk components read the URL: keep them inside Suspense. */}
      <Suspense>
        <SignIn />
      </Suspense>
    </AuthLayout>
  )
}
