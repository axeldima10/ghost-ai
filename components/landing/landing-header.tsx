import { useTranslations } from "next-intl"

import { LandingMenu } from "@/components/landing/landing-menu"
import { ScrollState } from "@/components/landing/scroll-state"
import { StartLink } from "@/components/landing/start-link"
import { accentLink, quietLink } from "@/components/landing/styles"
import { GhostMark } from "@/components/shell/ghost-mark"
import { LanguageMenu } from "@/components/shell/language-menu"
import { ThemeButton } from "@/components/shell/theme-button"
import { signInUrl, signUpUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

const HEADER_ID = "landing-header"

/** The page's sections, in order, as the header links to them. */
export const LANDING_SECTIONS = ["example", "how", "templates", "faq"] as const

/**
 * The only glass on the page: logo, the sections, language, theme and the
 * two ways in. On a phone the links and "Sign in" move to the menu.
 */
export function LandingHeader() {
  const t = useTranslations("landing.header")
  const links = LANDING_SECTIONS.map((id) => ({ href: `#${id}`, label: t(`nav.${id}`) }))

  return (
    <header id={HEADER_ID} className="sticky top-2 z-40 mx-2 sm:top-3 sm:mx-4">
      <ScrollState targetId={HEADER_ID} />
      <a
        href="#content"
        className={cn(accentLink, "absolute top-2.5 left-2 z-10 h-9 px-4 text-sm not-focus:sr-only")}
      >
        {t("skip")}
      </a>
      <div className="glass landing-bar mx-auto flex h-14 max-w-6xl items-center gap-2 rounded-full pr-2 pl-4 sm:gap-3">
        <GhostMark withName className="mr-auto lg:mr-0 max-sm:[&>span:last-child]:sr-only" />
        <nav aria-label={t("sections")} className="mx-auto max-lg:hidden">
          <ul className="flex items-center gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className={cn(quietLink, "h-9 px-3 text-sm")}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <LanguageMenu isPrerendered />
        <ThemeButton className="max-sm:hidden" />
        <StartLink href={signInUrl} className={cn(quietLink, "h-9 px-3 text-sm max-sm:hidden")}>
          {t("signIn")}
        </StartLink>
        <StartLink href={signUpUrl} className={cn(accentLink, "h-10 px-4 text-sm max-[380px]:hidden")}>
          {t("start")}
        </StartLink>
        <LandingMenu links={links} signInLabel={t("signIn")} className="lg:hidden" />
      </div>
    </header>
  )
}
