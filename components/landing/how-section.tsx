import { useTranslations } from "next-intl"

import { sectionTitle } from "@/components/landing/styles"

const STEPS = ["describe", "refine", "export"] as const

export function HowSection() {
  const t = useTranslations("landing.how")

  return (
    <section aria-labelledby="how-title" className="flex flex-col gap-8">
      <h2 id="how-title" className={sectionTitle}>
        {t("title")}
      </h2>
      <ol className="grid gap-8 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step} className="flex flex-col gap-2 border-t border-surface-border-subtle pt-5">
            <span aria-hidden className="tabular text-sm font-semibold text-brand-ink">
              {index + 1}
            </span>
            <h3 className="text-lg font-semibold text-copy-primary">{t(`steps.${step}.title`)}</h3>
            <p className="text-sm text-pretty text-copy-secondary">{t(`steps.${step}.text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
