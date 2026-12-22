import { useTranslations } from "next-intl"

import { TemplatePreview } from "@/components/editor/template-preview"
import { StartLink } from "@/components/landing/start-link"
import { sectionLead, sectionTitle } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { CANVAS_TEMPLATES } from "@/lib/starter-templates"

/** The starter templates; a card opens sign-up and keeps the choice. */
export function TemplatesSection() {
  const t = useTranslations("landing.templates")
  const tTemplates = useTranslations("editor.templates")

  return (
    <section aria-labelledby="templates-title" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h2 id="templates-title" className={sectionTitle}>
          {t("title")}
        </h2>
        <p className={sectionLead}>{t("lead")}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CANVAS_TEMPLATES.map((template) => {
          const name = tTemplates(`items.${template.messageKey}.name`)
          return (
            <li key={template.id}>
              <StartLink
                href={signUpUrl}
                templateId={template.id}
                aria-label={t("use", { name })}
                className="card-lift surface flex h-full flex-col gap-3 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <TemplatePreview diagram={template} />
                <span className="flex flex-col gap-1 px-1 pb-1">
                  <span className="text-sm font-semibold text-copy-primary">{name}</span>
                  <span className="text-xs text-pretty text-copy-secondary">
                    {tTemplates(`items.${template.messageKey}.description`)}
                  </span>
                </span>
              </StartLink>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
