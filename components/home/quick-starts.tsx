"use client"

import type { CSSProperties } from "react"

import { Plus } from "lucide-react"
import { useTranslations } from "next-intl"

import { useProjectActionsContext } from "@/components/editor/project-actions-context"
import { CANVAS_TEMPLATES } from "@/components/editor/starter-templates"
import { TemplatePreview } from "@/components/editor/template-preview"

const cardClass =
  "card-lift enter surface group flex w-full flex-col gap-3 p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

/**
 * Quick starts: a blank canvas and the starter templates. Each opens the
 * Create dialog (prefilled with the template's name); the new workspace then
 * imports the template.
 */
export function QuickStarts({ staggerFrom = 0 }: { staggerFrom?: number }) {
  const t = useTranslations("home.quickStart")
  const tTemplates = useTranslations("editor.templates.items")
  const { openCreate } = useProjectActionsContext()

  return (
    <section aria-labelledby="quick-starts" className="flex flex-col gap-3">
      <h2 id="quick-starts" className="kicker">
        {t("title")}
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <li>
          <button
            type="button"
            onClick={() => openCreate()}
            className={cardClass}
            style={{ "--stagger": staggerFrom } as CSSProperties}
          >
            <span className="flex aspect-[16/9] w-full items-center justify-center rounded-xl border border-dashed border-surface-border-subtle bg-page text-copy-muted transition-colors group-hover:text-brand-ink">
              <Plus aria-hidden className="size-8" />
            </span>
            <CardText
              name={t("blank.name")}
              description={t("blank.description")}
            />
          </button>
        </li>
        {CANVAS_TEMPLATES.map((template, index) => {
          const name = tTemplates(`${template.messageKey}.name`)
          return (
            <li key={template.id}>
              <button
                type="button"
                onClick={() => openCreate({ name, templateId: template.id })}
                aria-label={t("useTemplate", { name })}
                className={cardClass}
                style={{ "--stagger": staggerFrom + index + 1 } as CSSProperties}
              >
                <TemplatePreview diagram={template} />
                <CardText
                  name={name}
                  description={tTemplates(`${template.messageKey}.description`)}
                />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function CardText({ name, description }: { name: string; description: string }) {
  return (
    <span className="flex flex-col gap-0.5 px-0.5">
      <span className="text-sm font-medium text-copy-primary">{name}</span>
      <span className="line-clamp-2 text-xs text-copy-muted">{description}</span>
    </span>
  )
}
