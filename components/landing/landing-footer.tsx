import { useTranslations } from "next-intl"

import { LANDING_SECTIONS } from "@/components/landing/landing-header"
import { StartLink } from "@/components/landing/start-link"
import { pageWidth, quietLink } from "@/components/landing/styles"
import { GhostMark } from "@/components/shell/ghost-mark"
import { ThemeButton } from "@/components/shell/theme-button"
import { signInUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

export function LandingFooter() {
  const t = useTranslations("landing")

  return (
    <footer className={`${pageWidth} pt-16 pb-10`}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-surface-border-subtle pt-8">
        <div className="mr-auto flex flex-col gap-2">
          <GhostMark withName />
          <p className="text-sm text-copy-muted">{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("header.sections")}>
          <ul className="flex flex-wrap items-center gap-x-1">
            {LANDING_SECTIONS.map((id) => (
              <li key={id}>
                <a href={`#${id}`} className={cn(quietLink, "h-9 px-2 text-sm")}>
                  {t(`header.nav.${id}`)}
                </a>
              </li>
            ))}
            <li>
              <StartLink href={signInUrl} className={cn(quietLink, "h-9 px-2 text-sm")}>
                {t("header.signIn")}
              </StartLink>
            </li>
          </ul>
        </nav>
        <ThemeButton className="sm:hidden" />
      </div>
    </footer>
  )
}
