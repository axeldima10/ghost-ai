"use client"

import { ChevronDown } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"

import { LocaleFlag } from "@/components/shell/locale-flag"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { isLocale, LOCALE_LABELS, LOCALES } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

interface LanguageMenuProps {
  /** On a page with one prerendered version per language (the home page). */
  isPrerendered?: boolean
  /** Shows the flag alone in the button (the name stays for assistive tech). */
  isIconOnly?: boolean
  align?: "start" | "end"
  className?: string
}

/**
 * The language picker (spec 52a): a button with the flag and the code
 * ("EN", "FR"), and a menu listing each language written in itself.
 */
export function LanguageMenu({
  isPrerendered = false,
  isIconOnly = false,
  align = "end",
  className,
}: LanguageMenuProps) {
  const t = useTranslations("common")
  const current = useLocale()
  const { switchLocale, isPending } = useSwitchLocale({ isPrerendered })
  const locale = isLocale(current) ? current : LOCALES[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        // Starts with what the button shows, as voice control users say it.
        aria-label={
          isIconOnly
            ? `${t("language")}: ${LOCALE_LABELS[locale]}`
            : `${locale.toUpperCase()}, ${t("language")}: ${LOCALE_LABELS[locale]}`
        }
        title={t("language")}
        aria-busy={isPending}
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-surface-border px-2.5 text-xs font-semibold text-copy-primary outline-none transition-colors duration-(--duration-fast)",
          "hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-subtle",
          className,
        )}
      >
        <LocaleFlag locale={locale} />
        {!isIconOnly && <span>{locale.toUpperCase()}</span>}
        <ChevronDown aria-hidden className="size-3.5 text-copy-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} sideOffset={6} className="w-auto min-w-40 rounded-xl p-1.5">
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(next) => {
            if (isLocale(next) && next !== locale) switchLocale(next)
          }}
        >
          {LOCALES.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              lang={option}
              className="h-9 gap-2.5 rounded-lg pl-2.5"
            >
              <LocaleFlag locale={option} />
              {LOCALE_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
