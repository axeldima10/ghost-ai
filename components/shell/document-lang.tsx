"use client"

import { useLayoutEffect } from "react"

import type { Locale } from "@/lib/i18n/config"

/**
 * Sets `<html lang>` to the request's locale. The root layout cannot read the
 * locale itself (it renders outside Suspense), so the inline script sets it as
 * soon as this part of the page streams in, and the layout effect keeps it in
 * step after a language switch (a refresh does not re-run the script). Same
 * `text/plain`-on-the-client pattern as `ThemeScript`.
 */
export function DocumentLang({ locale }: { locale: Locale }) {
  useLayoutEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.lang=${JSON.stringify(locale)}`,
      }}
    />
  )
}
