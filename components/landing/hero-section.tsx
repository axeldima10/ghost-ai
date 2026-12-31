import { ArrowDown, ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { DEMO_ID, useShortenerDiagram } from "@/components/landing/demo-section"
import { HeroScene } from "@/components/landing/hero-scene"
import { StartLink } from "@/components/landing/start-link"
import { accentLink, block, displayTitle, largeLink, outlineLink } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { CLOUD_NAMES, STACK_CLOUDS, STACK_LANGUAGES } from "@/lib/starter-templates"
import { technologyName, technologyOf } from "@/lib/technologies"
import { cn } from "@/lib/utils"

/** The clouds a template can be switched to. They have no logo of their own in the catalog. */
const CLOUDS = STACK_CLOUDS.filter((cloud) => cloud !== "agnostic").map((cloud) => CLOUD_NAMES[cloud])

/**
 * A deep ink block, dark in both themes (spec 52a), whose picture is the
 * product itself (spec 52b): the URL shortener builds itself under the
 * title, cut by the block's bottom edge.
 */
export function HeroSection() {
  const t = useTranslations("landing")
  const diagram = useShortenerDiagram()

  return (
    <section
      aria-labelledby="hero-title"
      className={cn(block, "dark ink-block relative mt-3 overflow-hidden pt-14 sm:pt-20")}
    >
      <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-7 px-5 text-center">
        <p className="rounded-full border border-surface-border-subtle px-3.5 py-1.5 text-sm font-medium text-copy-secondary">
          {t("hero.kicker")}
        </p>
        <h1 id="hero-title" className={cn(displayTitle, "text-copy-primary")}>
          {t("hero.title")}
        </h1>
        <p className="max-w-2xl text-base text-pretty text-copy-secondary sm:text-xl">
          {t("hero.lead")}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <StartLink href={signUpUrl} className={cn(accentLink, largeLink, "group")}>
            {t("header.start")}
            <ArrowRight aria-hidden className="nudge-x size-4" />
          </StartLink>
          <a href={`#${DEMO_ID}`} className={cn(outlineLink, largeLink, "group")}>
            {t("hero.example")}
            <ArrowDown aria-hidden className="nudge-y size-4" />
          </a>
        </div>
      </div>
      {/* The stacks sit on the picture's top edge, like a toolbar over the canvas. */}
      <div className="relative mx-auto mt-10 -mb-12 flex w-[min(64rem,calc(100%-1.5rem))] flex-col gap-4 rounded-t-[1.75rem] border border-surface-border-subtle bg-surface p-3 pb-14 sm:mt-12 sm:p-6 sm:pb-16">
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-b border-surface-border-subtle px-2 pb-4">
          <p className="text-sm text-copy-muted">{t("hero.stacks")}</p>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5">
            {CLOUDS.map((name) => (
              <li key={name} className="font-display text-sm font-semibold text-copy-secondary sm:text-base">
                {name}
              </li>
            ))}
            {STACK_LANGUAGES.map((id) => {
              const kind = technologyOf(id)?.kind
              return (
                <li
                  key={id}
                  className="inline-flex items-center gap-2 font-display text-sm font-semibold text-copy-secondary sm:text-base"
                >
                  {kind && <ComponentIcon kind={kind} tech={id} className="size-4" />}
                  {technologyName(id)}
                </li>
              )
            })}
          </ul>
        </div>
        <HeroScene diagram={diagram} label={t("demo.diagram")} />
      </div>
    </section>
  )
}
