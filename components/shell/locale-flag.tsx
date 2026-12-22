import type { Locale } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

/**
 * The flag next to a language's code (spec 52a). Drawn in SVG: Windows shows
 * flag emoji as two letters. A flag names a country, so it is never shown
 * without the language's code or name. Flags keep their own colors in both
 * themes (the one exception to the token rule, see ui-context.md).
 */
export function LocaleFlag({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 30 20"
      className={cn("h-3.5 w-[1.3125rem] shrink-0 overflow-hidden rounded-[3px] ring-1 ring-surface-border", className)}
    >
      {locale === "fr" ? <France /> : <UnitedKingdom />}
    </svg>
  )
}

function France() {
  return (
    <>
      <rect width="10" height="20" fill="#002654" />
      <rect x="10" width="10" height="20" fill="#ffffff" />
      <rect x="20" width="10" height="20" fill="#ce1126" />
    </>
  )
}

/** The Union Jack, in a 30 × 20 box (cropped from its 2:1 shape). */
function UnitedKingdom() {
  return (
    <>
      <rect width="30" height="20" fill="#012169" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#ffffff" strokeWidth="4" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.6" />
      <path d="M15 0v20M0 10h30" stroke="#ffffff" strokeWidth="6" />
      <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.4" />
    </>
  )
}
