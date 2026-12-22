import { useTranslations } from "next-intl"

import { StartLink } from "@/components/landing/start-link"
import { accentLink, largeLink, sectionTitle } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

export function ClosingSection() {
  const t = useTranslations("landing")

  return (
    <section aria-labelledby="closing-title" className="flex flex-col items-center gap-5 text-center">
      <h2 id="closing-title" className={sectionTitle}>
        {t("closing.title")}
      </h2>
      <p className="max-w-xl text-base text-pretty text-copy-secondary">{t("closing.text")}</p>
      <StartLink href={signUpUrl} className={cn(accentLink, largeLink)}>
        {t("header.start")}
      </StartLink>
    </section>
  )
}
