import { ArrowDown, ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { DEMO_ID } from "@/components/landing/demo-section"
import { StartLink } from "@/components/landing/start-link"
import { accentLink, block, displayTitle, largeLink, outlineLink } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { CLOUD_NAMES, STACK_CLOUDS, STACK_LANGUAGES } from "@/lib/starter-templates"
import { technologyName } from "@/lib/technologies"
import { cn } from "@/lib/utils"

/** The stacks a template can be switched to, as the hero lists them. */
const STACK_NAMES = [
  ...STACK_CLOUDS.filter((cloud) => cloud !== "agnostic").map((cloud) => CLOUD_NAMES[cloud]),
  ...STACK_LANGUAGES.map(technologyName),
]

/** A deep ink block, dark in both themes (spec 52a). */
export function HeroSection() {
  const t = useTranslations("landing")

  return (
    <section
      aria-labelledby="hero-title"
      className={cn(block, "dark ink-block relative mt-3 overflow-hidden pt-20 pb-14 sm:pt-28 sm:pb-16")}
    >
      <HeroGlow />
      <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-7 px-5 text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-surface-border-subtle px-3.5 py-1.5 text-sm font-medium text-copy-secondary">
          <span aria-hidden className="size-1.5 rounded-full bg-brand" />
          {t("hero.kicker")}
        </p>
        <h1 id="hero-title" className={cn(displayTitle, "text-copy-primary")}>
          {t("hero.title")}
        </h1>
        <p className="max-w-2xl text-base text-pretty text-copy-secondary sm:text-xl">
          {t("hero.lead")}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <StartLink href={signUpUrl} className={cn(accentLink, largeLink)}>
            {t("header.start")}
            <ArrowRight aria-hidden className="size-4" />
          </StartLink>
          <a href={`#${DEMO_ID}`} className={cn(outlineLink, largeLink)}>
            {t("hero.example")}
            <ArrowDown aria-hidden className="size-4" />
          </a>
        </div>
        <div className="mt-10 flex flex-col items-center gap-3 sm:mt-16">
          <p className="text-xs font-medium tracking-wide text-copy-muted uppercase">{t("hero.stacks")}</p>
          <ul className="flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2">
            {STACK_NAMES.map((name) => (
              <li key={name} className="font-display text-lg font-semibold text-copy-secondary sm:text-xl">
                {name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/** A soft accent light behind the title, drawn with the accent token. */
function HeroGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {/* A gradient, not a blurred shape: nothing to repaint on a phone. */}
      <div className="absolute inset-x-0 top-0 h-[40rem] bg-[radial-gradient(ellipse_60%_55%_at_50%_0%,color-mix(in_srgb,var(--accent-primary)_28%,transparent),transparent)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,var(--border-default)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,black,transparent_75%)] bg-[size:28px_28px]" />
    </div>
  )
}
