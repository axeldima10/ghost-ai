import { Suspense } from "react"

import { SignIn } from "@clerk/nextjs"

import { AuthLayout } from "@/components/auth/auth-layout"
import { authCardAppearance } from "@/lib/clerk-appearance"

export default function SignInPage() {
  return (
    <AuthLayout>
      {/* Catch-all Clerk components read the URL: keep them inside Suspense. */}
      <Suspense>
        <SignIn appearance={authCardAppearance} />
      </Suspense>
    </AuthLayout>
  )
}
