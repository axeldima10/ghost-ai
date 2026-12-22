"use client"

import type { KeyboardEvent } from "react"

import { useLocale, useTranslations } from "next-intl"

import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { LOCALE_LABELS, LOCALES } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

interface LanguageSwitchProps {
  /** Shows the language codes ("EN", "FR"); the names stay for assistive tech. */
  compact?: boolean
  /** On a page with one prerendered version per language (the home page). */
  isPrerendered?: boolean
  className?: string
}

/**
 * English / Français segmented control (a radio group). Each language is
 * written in itself, never as a flag.
 */
export function LanguageSwitch({
  compact = false,
  isPrerendered = false,
  className,
}: LanguageSwitchProps) {
  const t = useTranslations("common")
  const current = useLocale()
  const { switchLocale, isPending } = useSwitchLocale({ isPrerendered })

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const index = LOCALES.indexOf(current)
    const next = LOCALES[(index + step + LOCALES.length) % LOCALES.length]
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-locale="${next}"]`)
      ?.focus()
    switchLocale(next)
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("language")}
      aria-busy={isPending}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-surface-border bg-subtle/60 p-0.5",
        className,
      )}
    >
      {LOCALES.map((locale) => {
        const checked = locale === current
        return (
          <button
            key={locale}
            type="button"
            role="radio"
            aria-checked={checked}
            lang={locale}
            tabIndex={checked ? 0 : -1}
            data-locale={locale}
            aria-label={compact ? LOCALE_LABELS[locale] : undefined}
            title={compact ? LOCALE_LABELS[locale] : undefined}
            onClick={() => {
              if (!checked) switchLocale(locale)
            }}
            className={cn(
              "inline-flex h-7 items-center rounded-lg text-xs font-medium text-copy-muted transition-colors duration-150",
              compact ? "px-2" : "px-2.5",
              "hover:text-copy-primary",
              checked &&
                "bg-elevated text-copy-primary shadow-card ring-1 ring-surface-border-subtle",
            )}
          >
            {compact ? locale.toUpperCase() : LOCALE_LABELS[locale]}
          </button>
        )
      })}
    </div>
  )
}
