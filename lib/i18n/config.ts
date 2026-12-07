/**
 * Locales the app speaks. Adding one = a new `messages/{locale}.json` and an
 * entry here (plus its label).
 */
export const LOCALES = ["en", "fr"] as const

export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = "en"

/** Cookie holding the user's choice (next-intl's conventional name). */
export const LOCALE_COOKIE = "NEXT_LOCALE"

/** One year: the choice should outlive sessions. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Each language named in itself, never with a flag. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  fr: "Français",
}

/** Menu action to switch to a locale, written in that locale. */
export const LOCALE_SWITCH_LABELS: Record<Locale, string> = {
  en: "Show in English",
  fr: "Afficher en français",
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value)
}

/**
 * The best supported locale for an `Accept-Language` header, by quality
 * (`fr-CA;q=0.9` counts as `fr`). Null when nothing matches.
 */
export function matchAcceptLanguage(header: string | null): Locale | null {
  if (!header) return null
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";")
      const q = params
        .map((param) => param.trim())
        .find((param) => param.startsWith("q="))
      const quality = q ? Number.parseFloat(q.slice(2)) : 1
      return {
        language: tag.trim().toLowerCase().split("-")[0],
        quality: Number.isFinite(quality) ? quality : 0,
        index,
      }
    })
    .filter((entry) => entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
  return ranked.map((entry) => entry.language).find(isLocale) ?? null
}

/** Cookie first, then the browser's languages, then English. */
export function resolveLocale(
  cookieValue: string | undefined,
  acceptLanguage: string | null,
): Locale {
  if (isLocale(cookieValue)) return cookieValue
  return matchAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE
}
