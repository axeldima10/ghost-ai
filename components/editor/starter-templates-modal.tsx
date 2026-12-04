"use client"

import { Download } from "lucide-react"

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
  /** Called with the chosen template; the modal closes afterwards. */
  onImport: (template: CanvasTemplate) => void
}

/** Dialog listing the starter templates as cards with a diagram preview. */
export function StarterTemplatesModal({
  open,
  onOpenChange,
  onImport,
}: StarterTemplatesModalProps) {
  function handleImport(template: CanvasTemplate) {
    onImport(template)
    onOpenChange(false)
  }

  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Starter templates"
      description="Start from a pre-built diagram. Importing replaces everything on the current canvas."
      contentClassName="sm:max-w-3xl"
    >
      <ul className="-mx-2 grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto px-2 py-1 sm:grid-cols-2">
        {CANVAS_TEMPLATES.map((template) => (
          <li
            key={template.id}
            className="flex flex-col gap-3 rounded-2xl border border-surface-border bg-surface p-3"
          >
            <TemplatePreview template={template} />
            <div className="flex flex-1 flex-col gap-1">
              <h3 className="text-sm font-medium text-copy-primary">
                {template.name}
              </h3>
              <p className="text-xs text-copy-muted">{template.description}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => handleImport(template)}
              aria-label={`Import the ${template.name} template`}
            >
              <Download />
              Import
            </Button>
          </li>
        ))}
      </ul>
    </EditorDialog>
  )
}
