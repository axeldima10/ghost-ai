import { useTranslations } from "next-intl"

import { sectionLead, sectionTitle } from "@/components/landing/styles"
import { AI_PROVIDER_INFO, AI_PROVIDERS } from "@/lib/ai-providers"

const POINTS = ["required", "stored", "billed"] as const

/** Bring your own key (spec 45): only what `architecture-context.md` states. */
export function KeySection() {
  const t = useTranslations("landing.key")

  return (
    <section aria-labelledby="key-title" className="grid gap-8 lg:grid-cols-2 lg:gap-16">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 id="key-title" className={sectionTitle}>
            {t("title")}
          </h2>
          <p className={sectionLead}>{t("lead")}</p>
        </div>
        <ul aria-label={t("providers")} className="flex flex-wrap gap-2">
          {AI_PROVIDERS.map((provider) => (
            <li
              key={provider}
              className="rounded-xl border border-surface-border-subtle bg-surface px-3 py-1.5 text-sm font-medium text-copy-primary"
            >
              {provider === "openai-compatible" ? t("compatible") : AI_PROVIDER_INFO[provider].name}
            </li>
          ))}
        </ul>
      </div>
      <dl className="flex flex-col divide-y divide-surface-border-subtle border-y border-surface-border-subtle">
        {POINTS.map((point) => (
          <div key={point} className="flex flex-col gap-1 py-5">
            <dt className="font-semibold text-copy-primary">{t(`points.${point}.title`)}</dt>
            <dd className="text-sm text-pretty text-copy-secondary">{t(`points.${point}.text`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
