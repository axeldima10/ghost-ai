import { cookies, headers } from "next/headers"
import { getRequestConfig } from "next-intl/server"

import { isLocale, LOCALE_COOKIE, resolveLocale, type Locale } from "@/lib/i18n/config"

async function loadMessages(locale: Locale) {
  return (await import(`../messages/${locale}.json`)).default
}

/**
 * next-intl request config, without locale routing: URLs carry no locale.
 * The locale comes from the `NEXT_LOCALE` cookie, then `Accept-Language`,
 * then English. Reading them is dynamic, so everything that translates on the
 * server renders inside the app layout's Suspense boundary. The public home
 * page is prerendered per language: it names its locale with
 * `setRequestLocale`, and neither the cookie nor the headers are read.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const named = await requestLocale
  if (isLocale(named)) return { locale: named, messages: await loadMessages(named) }

  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])
  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerStore.get("accept-language"),
  )
  return {
    locale,
    messages: await loadMessages(locale),
  }
})
