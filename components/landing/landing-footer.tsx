import { useTranslations } from "next-intl"

import { LANDING_SECTIONS } from "@/components/landing/landing-header"
import { StartLink } from "@/components/landing/start-link"
import { pageWidth, quietLink } from "@/components/landing/styles"
import { ThemeButton } from "@/components/shell/theme-button"
import { signInUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

/** A mast (spec 52b): the name set large over the links, so the page ends firmly. */
export function LandingFooter() {
  const t = useTranslations("landing")
  const tCommon = useTranslations("common")

  return (
    <footer className={`${pageWidth} flex flex-col gap-8 pt-20 pb-10`}>
      <p className="font-display text-[clamp(4rem,15vw,11rem)] leading-[0.85] font-semibold tracking-[-0.03em] text-copy-primary">
        {tCommon("appName")}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-surface-border-subtle pt-8">
        <p className="mr-auto text-sm text-copy-muted">{t("footer.tagline")}</p>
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
