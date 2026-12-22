"use client"

import { useTransition } from "react"

import { useRouter } from "next/navigation"

import { setLocale } from "@/lib/i18n/actions"
import type { Locale } from "@/lib/i18n/config"

/**
 * Switches the app language: the server action stores the choice in the
 * `NEXT_LOCALE` cookie and refreshes the page, without a full reload.
 *
 * `isPrerendered`: the page has one prerendered version per language, picked
 * by `proxy.ts` (the home page). The action re-renders the version already
 * open, so the page is asked for again, now with the new cookie.
 */
export function useSwitchLocale({ isPrerendered = false }: { isPrerendered?: boolean } = {}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function switchLocale(locale: Locale) {
    startTransition(async () => {
      await setLocale(locale)
      if (isPrerendered) startTransition(() => router.refresh())
    })
  }

  return { switchLocale, isPending }
}
