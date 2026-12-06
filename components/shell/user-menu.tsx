"use client"

import { UserButton } from "@clerk/nextjs"
import { Languages } from "lucide-react"
import { useLocale } from "next-intl"

import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { LOCALE_SWITCH_LABELS, LOCALES } from "@/lib/i18n/config"

type UserButtonAppearance = Parameters<typeof UserButton>[0]["appearance"]

interface UserMenuProps {
  appearance?: UserButtonAppearance
}

/**
 * The signed-in user's Clerk menu, plus one action per other language
 * ("Afficher en français" / "Show in English", written in that language).
 */
export function UserMenu({ appearance }: UserMenuProps) {
  const current = useLocale()
  const { switchLocale } = useSwitchLocale()

  return (
    <UserButton appearance={appearance}>
      <UserButton.MenuItems>
        {LOCALES.filter((locale) => locale !== current).map((locale) => (
          <UserButton.Action
            key={locale}
            label={LOCALE_SWITCH_LABELS[locale]}
            labelIcon={<Languages className="size-4" />}
            onClick={() => switchLocale(locale)}
          />
        ))}
      </UserButton.MenuItems>
    </UserButton>
  )
}
