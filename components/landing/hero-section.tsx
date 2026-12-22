import { useTranslations } from "next-intl"

import { DEMO_ID } from "@/components/landing/demo-section"
import { StartLink } from "@/components/landing/start-link"
import { accentLink, largeLink, outlineLink } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

export function HeroSection() {
  const t = useTranslations("landing")

  return (
    <section className="-mb-8 flex flex-col items-center gap-6 pt-16 text-center sm:-mb-14 sm:pt-24">
      <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-balance text-copy-primary sm:text-5xl lg:text-6xl">
        {t("hero.title")}
      </h1>
      <p className="max-w-2xl text-base text-pretty text-copy-secondary sm:text-lg">
        {t("hero.lead")}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <StartLink href={signUpUrl} className={cn(accentLink, largeLink)}>
          {t("header.start")}
        </StartLink>
        <a href={`#${DEMO_ID}`} className={cn(outlineLink, largeLink)}>
          {t("hero.example")}
        </a>
      </div>
    </section>
  )
}
