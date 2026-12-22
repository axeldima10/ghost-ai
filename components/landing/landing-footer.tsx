import { useTranslations } from "next-intl"

import { StartLink } from "@/components/landing/start-link"
import { quietLink } from "@/components/landing/styles"
import { GhostMark } from "@/components/shell/ghost-mark"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { signInUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

export function LandingFooter() {
  const t = useTranslations("landing")

  return (
    <footer className="mx-auto mt-24 w-full max-w-6xl px-4 pb-8 sm:mt-32 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-surface-border-subtle pt-6">
        <GhostMark withName />
        <p className="mr-auto text-sm text-copy-muted">{t("footer.tagline")}</p>
        <StartLink href={signInUrl} className={cn(quietLink, "h-9 px-2 text-sm")}>
          {t("header.signIn")}
        </StartLink>
        <ThemeToggle className="md:hidden" />
      </div>
    </footer>
  )
}
