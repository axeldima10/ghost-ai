import { Plus } from "lucide-react"
import { useTranslations } from "next-intl"

import { eyebrow, pageWidth, sectionTitle } from "@/components/landing/styles"

const QUESTIONS = ["price", "stacks", "languages", "agents", "data"] as const

/**
 * Soft filled rows with a round "+" that turns into a "×" (spec 52a).
 * Native disclosures: they work without JavaScript and with find-in-page.
 */
export function FaqSection() {
  const t = useTranslations("landing.faq")

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`${pageWidth} grid scroll-mt-24 gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16`}
    >
      <div className="flex flex-col gap-4">
        <p className={eyebrow}>{t("eyebrow")}</p>
        <h2 id="faq-title" className={sectionTitle}>
          {t("title")}
        </h2>
      </div>
      <div className="flex flex-col gap-3">
        {QUESTIONS.map((question) => (
          <details
            key={question}
            className="group rounded-3xl bg-surface transition-colors duration-(--duration-base) open:bg-elevated open:shadow-card"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-5 text-base font-semibold text-copy-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-lg [&::-webkit-details-marker]:hidden">
              {t(`items.${question}.question`)}
              <span
                aria-hidden
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-dim text-brand-ink transition-transform duration-(--duration-base) group-open:rotate-45"
              >
                <Plus className="size-4" />
              </span>
            </summary>
            <p className="max-w-prose px-6 pb-6 text-sm text-pretty text-copy-secondary sm:text-base">
              {t(`items.${question}.answer`)}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}
