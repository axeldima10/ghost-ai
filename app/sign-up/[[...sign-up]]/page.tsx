import { Suspense } from "react"

import { SignUp } from "@clerk/nextjs"

import { AuthLayout } from "@/components/auth/auth-layout"

export default function SignUpPage() {
  return (
    <AuthLayout>
      {/* Catch-all Clerk components read the URL: keep them inside Suspense. */}
      <Suspense>
        <SignUp />
      </Suspense>
    </AuthLayout>
  )
}
