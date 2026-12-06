import { cookies, headers } from "next/headers"
import { getRequestConfig } from "next-intl/server"

import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n/config"

/**
 * next-intl request config, without locale routing: URLs carry no locale.
 * The locale comes from the `NEXT_LOCALE` cookie, then `Accept-Language`,
 * then English. Reading them is dynamic, so everything that translates on the
 * server renders inside the root layout's Suspense boundary.
 */
export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])
  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerStore.get("accept-language"),
  )
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  }
})
