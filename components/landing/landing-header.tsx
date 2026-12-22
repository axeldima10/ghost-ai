import { useTranslations } from "next-intl"

import { StartLink } from "@/components/landing/start-link"
import { accentLink, quietLink } from "@/components/landing/styles"
import { GhostMark } from "@/components/shell/ghost-mark"
import { LanguageSwitch } from "@/components/shell/language-switch"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { signInUrl, signUpUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

/** The only glass on the page. On a phone the theme switch is in the footer. */
export function LandingHeader() {
  const t = useTranslations("landing.header")

  return (
    <header className="sticky top-2 z-40 mx-2 sm:mx-4">
      <a
        href="#content"
        className={cn(
          accentLink,
          "absolute top-1.5 left-2 z-10 h-9 px-3 text-sm not-focus:sr-only",
        )}
      >
        {t("skip")}
      </a>
      <div className="glass mx-auto flex h-14 max-w-6xl items-center gap-2 rounded-2xl px-2 sm:gap-3 sm:px-3">
        <GhostMark withName className="mr-auto max-sm:[&>span:last-child]:sr-only" />
        <LanguageSwitch compact isPrerendered />
        <ThemeToggle className="max-md:hidden" />
        <nav aria-label={t("label")} className="flex items-center gap-1 sm:gap-2">
          <StartLink href={signInUrl} className={cn(quietLink, "h-9 px-2 text-sm sm:px-3")}>
            {t("signIn")}
          </StartLink>
          <StartLink href={signUpUrl} className={cn(accentLink, "h-9 px-3 text-sm")}>
            {t("start")}
          </StartLink>
        </nav>
      </div>
    </header>
  )
}
