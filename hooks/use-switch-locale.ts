"use client"

import { useTransition } from "react"

import { setLocale } from "@/lib/i18n/actions"
import type { Locale } from "@/lib/i18n/config"

/**
 * Switches the app language: the server action stores the choice in the
 * `NEXT_LOCALE` cookie and refreshes the page, without a full reload.
 */
export function useSwitchLocale() {
  const [isPending, startTransition] = useTransition()

  function switchLocale(locale: Locale) {
    startTransition(async () => {
      await setLocale(locale)
    })
  }

  return { switchLocale, isPending }
}
