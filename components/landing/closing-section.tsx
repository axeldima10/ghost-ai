import { ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { StartLink } from "@/components/landing/start-link"
import { block, displayTitle, largeLink } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

/** The last call to action, on the accent block (spec 52a). */
export function ClosingSection() {
  const t = useTranslations("landing")

  return (
    <section aria-labelledby="closing-title" className={cn(block, "bg-brand px-5 py-20 text-on-brand sm:py-28")}>
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-7 text-center">
        <h2 id="closing-title" className={displayTitle}>
          {t("closing.title")}
        </h2>
        <p className="max-w-xl text-base text-pretty opacity-90 sm:text-lg">{t("closing.text")}</p>
        <StartLink
          href={signUpUrl}
          className={cn(
            largeLink,
            "group inline-flex items-center gap-2 rounded-full bg-on-brand font-semibold text-brand-ink outline-none transition-[opacity,translate] duration-(--duration-fast) hover:opacity-90 focus-visible:ring-3 focus-visible:ring-on-brand/60 active:translate-y-px",
          )}
        >
          {t("header.start")}
          <ArrowRight aria-hidden className="nudge-x size-4" />
        </StartLink>
      </div>
    </section>
  )
}
