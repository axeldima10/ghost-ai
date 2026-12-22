import type { ReactNode } from "react"

import { ClerkProvider } from "@clerk/nextjs"
import { enUS, frFR } from "@clerk/localizations"
import { NextIntlClientProvider } from "next-intl"
import { getLocale } from "next-intl/server"

import { AppToaster } from "@/components/shell/app-toaster"
import { DocumentLang } from "@/components/shell/document-lang"
import { clerkAppearance } from "@/lib/clerk-appearance"
import { EDITOR_HOME_PATH } from "@/lib/editor-routes"
import type { Locale } from "@/lib/i18n/config"

const CLERK_LOCALIZATIONS = { en: enUS, fr: frFR } satisfies Record<Locale, unknown>

/**
 * Providers that depend on the request's locale: Clerk (localized) and
 * next-intl (messages for client components), plus the toasts. Reading the locale is dynamic,
 * so the app layout renders this inside Suspense.
 */
export async function AppProviders({ children }: { children: ReactNode }) {
  const locale = await getLocale()

  return (
    <ClerkProvider
      appearance={clerkAppearance}
      localization={CLERK_LOCALIZATIONS[locale]}
      // Straight to the projects home, not through the public home page.
      signInFallbackRedirectUrl={EDITOR_HOME_PATH}
      signUpFallbackRedirectUrl={EDITOR_HOME_PATH}
    >
      <NextIntlClientProvider>
        <DocumentLang locale={locale} />
        {children}
        <AppToaster />
      </NextIntlClientProvider>
    </ClerkProvider>
  )
}
