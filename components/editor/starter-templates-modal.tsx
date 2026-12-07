"use client"

import { useState } from "react"

import { Download } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog } from "@/components/editor/editor-dialog"
import {
  CANVAS_TEMPLATES,
  type CanvasTemplate,
} from "@/components/editor/starter-templates"
import { TemplatePreview } from "@/components/editor/template-preview"
import { Button } from "@/components/ui/button"

interface StarterTemplatesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * Called with the chosen template. Returns whether it was imported: the
   * modal closes on success and stays open with an error otherwise.
   */
  onImport: (template: CanvasTemplate) => boolean
}

/** Dialog listing the starter templates as cards with a diagram preview. */
export function StarterTemplatesModal({
  open,
  onOpenChange,
  onImport,
}: StarterTemplatesModalProps) {
  const t = useTranslations("editor.templates")
  const [hasImportError, setHasImportError] = useState(false)

  function handleOpenChange(next: boolean) {
    setHasImportError(false)
    onOpenChange(next)
  }

  function handleImport(template: CanvasTemplate) {
    if (onImport(template)) {
      handleOpenChange(false)
    } else {
      setHasImportError(true)
    }
  }

  return (
    <EditorDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("title")}
      description={t("description")}
      contentClassName="sm:max-w-3xl"
    >
      {hasImportError && (
        <p role="alert" className="text-sm text-error">
          {t("notReady")}
        </p>
      )}
      <ul className="-mx-2 grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto px-2 py-1 sm:grid-cols-2">
        {CANVAS_TEMPLATES.map((template) => {
          const name = t(`items.${template.messageKey}.name`)
          return (
            <li
              key={template.id}
              className="flex flex-col gap-3 rounded-2xl border border-surface-border bg-surface p-3"
            >
              <TemplatePreview
                diagram={template}
                label={t("preview", { name })}
              />
              <div className="flex flex-1 flex-col gap-1">
                <h3 className="text-sm font-medium text-copy-primary">
                  {name}
                </h3>
                <p className="text-xs text-copy-muted">
                  {t(`items.${template.messageKey}.description`)}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => handleImport(template)}
                aria-label={t("useNamed", { name })}
              >
                <Download />
                {t("use")}
              </Button>
            </li>
          )
        })}
      </ul>
    </EditorDialog>
  )
}
