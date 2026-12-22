import { useTranslations } from "next-intl"

import { block, eyebrow, sectionLead, sectionTitle } from "@/components/landing/styles"
import { AI_PROVIDER_INFO, AI_PROVIDERS } from "@/lib/ai-providers"
import { cn } from "@/lib/utils"

const POINTS = ["required", "stored", "billed"] as const

/** Bring your own key (spec 45), on a deep ink block: only what `architecture-context.md` states. */
export function KeySection() {
  const t = useTranslations("landing.key")

  return (
    <section aria-labelledby="key-title" className={cn(block, "dark ink-block py-16 sm:py-24")}>
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 sm:px-9 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <p className={eyebrow}>{t("eyebrow")}</p>
            <h2 id="key-title" className={sectionTitle}>
              {t("title")}
            </h2>
            <p className={sectionLead}>{t("lead")}</p>
          </div>
          <ul aria-label={t("providers")} className="flex flex-wrap gap-2">
            {AI_PROVIDERS.map((provider) => (
              <li
                key={provider}
                className="rounded-full border border-surface-border-subtle px-4 py-2 text-sm font-medium text-copy-primary"
              >
                {provider === "openai-compatible" ? t("compatible") : AI_PROVIDER_INFO[provider].name}
              </li>
            ))}
          </ul>
        </div>
        <dl className="flex flex-col gap-3">
          {POINTS.map((point, index) => (
            <div key={point} className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 rounded-3xl bg-surface p-6">
              <dt className="contents">
                <span aria-hidden className="tabular row-span-2 font-display text-xl font-semibold text-brand-ink">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-lg font-semibold text-copy-primary">{t(`points.${point}.title`)}</span>
              </dt>
              <dd className="col-start-2 text-sm text-pretty text-copy-secondary">{t(`points.${point}.text`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
