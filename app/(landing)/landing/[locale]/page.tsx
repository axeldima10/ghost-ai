import { Suspense } from "react"
import type { Metadata } from "next"

import { auth } from "@clerk/nextjs/server"
import { notFound, redirect } from "next/navigation"
import { NextIntlClientProvider } from "next-intl"
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server"

import { clashGrotesk } from "@/app/fonts/clash-grotesk"
import { ClosingSection } from "@/components/landing/closing-section"
import { DemoSection } from "@/components/landing/demo-section"
import { FaqSection } from "@/components/landing/faq-section"
import { FeaturesSection } from "@/components/landing/features-section"
import { HeroSection } from "@/components/landing/hero-section"
import { HowSection } from "@/components/landing/how-section"
import { KeySection } from "@/components/landing/key-section"
import { LandingFooter } from "@/components/landing/landing-footer"
import { LandingHeader } from "@/components/landing/landing-header"
import { MotionScript } from "@/components/landing/motion-script"
import { TemplatesSection } from "@/components/landing/templates-section"
import { Backdrop } from "@/components/shell/backdrop"
import { DocumentLang } from "@/components/shell/document-lang"
import { LANDING_PATH } from "@/lib/auth-routes"
import { EDITOR_HOME_PATH } from "@/lib/editor-routes"
import { isLocale, LOCALES, type Locale } from "@/lib/i18n/config"

type LandingPageProps = PageProps<"/landing/[locale]">

/** Open Graph wants a region. */
const OG_LOCALES: Record<Locale, string> = { en: "en_US", fr: "fr_FR" }

/**
 * The whole page depends on the language in the URL, so there is no shell to
 * show before it: a `<Suspense>` around everything would only add an empty
 * frame. Each language is prerendered whole (below), so the page may block.
 */
export const instant = false

/** One prerendered page per language; `proxy.ts` picks it for `/`. */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

async function readLocale(params: LandingPageProps["params"]): Promise<Locale> {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return locale
}

export async function generateMetadata({ params }: LandingPageProps): Promise<Metadata> {
  const locale = await readLocale(params)
  const t = await getTranslations({ locale, namespace: "landing.meta" })
  const title = t("title")
  const description = t("description")
  return {
    title,
    description,
    alternates: { canonical: LANDING_PATH },
    openGraph: { type: "website", siteName: "Ghost AI", url: LANDING_PATH, title, description, locale: OG_LOCALES[locale] },
    twitter: { card: "summary_large_image", title, description },
  }
}

/** Signed-in people go to their projects. Streams in apart from the page. */
async function SignedInRedirect(): Promise<null> {
  const { isAuthenticated } = await auth()
  if (isAuthenticated) redirect(EDITOR_HOME_PATH)
  return null
}

/** Only what the page's client components say: the app's messages are 10× bigger. */
async function clientMessages() {
  const { common, landing, play, editor, scenarios } = await getMessages()
  const { items, stack } = editor.templates
  return {
    common,
    play,
    landing: { demo: landing.demo, header: landing.header },
    editor: { templates: { stack, items: { urlShortener: items.urlShortener } } },
    scenarios: { urlShortener: scenarios.urlShortener },
  }
}

/** The public home page (spec 52), served at `/`. */
export default async function LandingPage({ params }: LandingPageProps) {
  const locale = await readLocale(params)
  setRequestLocale(locale)

  return (
    <NextIntlClientProvider locale={locale} messages={await clientMessages()}>
      <DocumentLang locale={locale} />
      <MotionScript />
      <Suspense>
        <SignedInRedirect />
      </Suspense>
      <div className={`${clashGrotesk.variable} relative isolate flex flex-1 flex-col`}>
        <Backdrop />
        <LandingHeader />
        <main id="content" className="flex w-full flex-col gap-24 pb-3 sm:gap-36">
          <HeroSection />
          <DemoSection locale={locale} />
          <HowSection />
          <FeaturesSection />
          <TemplatesSection />
          <KeySection />
          <FaqSection />
          <ClosingSection />
        </main>
        <LandingFooter />
      </div>
    </NextIntlClientProvider>
  )
}
