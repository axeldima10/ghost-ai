"use server"

import { refresh } from "next/cache"
import { cookies } from "next/headers"

import {
  isLocale,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
} from "@/lib/i18n/config"

/**
 * Saves the language choice and re-renders the current page in it, without a
 * full reload. Unknown values are ignored.
 */
export async function setLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) return
  const cookieStore = await cookies()
  cookieStore.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
  })
  refresh()
}
