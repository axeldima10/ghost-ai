import { ArrowUpRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { TemplatePreview } from "@/components/editor/template-preview"
import { StartLink } from "@/components/landing/start-link"
import { PlayOnView } from "@/components/landing/play-on-view"
import { pageWidth, sectionLead, sectionTitle } from "@/components/landing/styles"
import { signUpUrl } from "@/lib/auth-routes"
import { CANVAS_TEMPLATES } from "@/lib/starter-templates"

/** The starter templates; a card opens sign-up and keeps the choice. */
export function TemplatesSection() {
  const t = useTranslations("landing.templates")
  const tTemplates = useTranslations("editor.templates")

  return (
    <section id="templates" aria-labelledby="templates-title" className={`${pageWidth} flex scroll-mt-24 flex-col gap-10`}>
      <PlayOnView className="reveal flex flex-col gap-4">
        <h2 id="templates-title" className={sectionTitle}>
          {t("title")}
        </h2>
        <p className={sectionLead}>{t("lead")}</p>
      </PlayOnView>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CANVAS_TEMPLATES.map((template) => {
          const name = tTemplates(`items.${template.messageKey}.name`)
          return (
            <li key={template.id}>
              <StartLink
                href={signUpUrl}
                templateId={template.id}
                className="card-lift group flex h-full flex-col gap-4 rounded-[1.75rem] border border-surface-border bg-surface p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <TemplatePreview diagram={template} className="rounded-[1.25rem]" />
                <span className="flex flex-col gap-1.5 px-2 pb-2">
                  <span className="flex items-center justify-between gap-2 font-display text-lg font-semibold text-copy-primary">
                    <span>
                      <span aria-hidden>{name}</span>
                      <span className="sr-only">{t("use", { name })}</span>
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-4 shrink-0 text-copy-muted transition-[color,translate] duration-(--duration-fast) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-ink"
                    />
                  </span>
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
