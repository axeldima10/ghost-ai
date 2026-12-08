"use client"

import { UserButton } from "@clerk/nextjs"
import { KeyRound, Languages } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"

import { useOptionalAiConnection } from "@/components/shell/ai-connection-provider"
import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { LOCALE_SWITCH_LABELS, LOCALES } from "@/lib/i18n/config"

type UserButtonAppearance = Parameters<typeof UserButton>[0]["appearance"]

interface UserMenuProps {
  appearance?: UserButtonAppearance
}

/**
 * The signed-in user's Clerk menu, plus "AI settings" (spec 45, where the
 * app's shells provide the AI connection; with a small dot while not
 * connected, spec 45a) and one action per other language
 * ("Afficher en français" / "Show in English", written in that language).
 */
export function UserMenu({ appearance }: UserMenuProps) {
  const current = useLocale()
  const { switchLocale } = useSwitchLocale()
  const t = useTranslations("aiSettings")
  const aiConnection = useOptionalAiConnection()

  return (
    <UserButton appearance={appearance}>
      <UserButton.MenuItems>
        {aiConnection && (
          <UserButton.Action
            label={t("menuItem")}
            labelIcon={
              <span className="relative flex">
                <KeyRound className="size-4" />
                {aiConnection.isDisconnected && (
                  <span
                    aria-hidden
                    className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand ring-2 ring-popover"
                  />
                )}
              </span>
            }
            onClick={aiConnection.openSettings}
          />
        )}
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
