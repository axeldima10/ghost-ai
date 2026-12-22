import { ChevronDown } from "lucide-react"
import { useTranslations } from "next-intl"

import { sectionTitle } from "@/components/landing/styles"

const QUESTIONS = ["price", "stacks", "languages", "agents", "data"] as const

/** Native disclosures: they work without JavaScript and with find-in-page. */
export function FaqSection() {
  const t = useTranslations("landing.faq")

  return (
    <section aria-labelledby="faq-title" className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
      <h2 id="faq-title" className={sectionTitle}>
        {t("title")}
      </h2>
      <div className="flex flex-col divide-y divide-surface-border-subtle border-y border-surface-border-subtle">
        {QUESTIONS.map((question) => (
          <details key={question} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl py-4 font-medium text-copy-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {t(`items.${question}.question`)}
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-copy-muted transition-transform duration-(--duration-base) group-open:rotate-180"
              />
            </summary>
            <p className="max-w-prose pb-5 text-sm text-pretty text-copy-secondary">
              {t(`items.${question}.answer`)}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}
