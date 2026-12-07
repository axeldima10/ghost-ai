"use client"

import { useState } from "react"

import { Download, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog, dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { Button } from "@/components/ui/button"
import { EXPORT_FORMATS, type CanvasExportOptions, type ExportFormat } from "@/lib/canvas-export"
import { cn } from "@/lib/utils"

/** Why an export did not happen (`editor.export.errors.*`). */
export type ExportFailure = "empty" | "failed"

interface ExportImageDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Renders and downloads the image; resolves with a failure reason, or null. */
  onExport: (options: CanvasExportOptions) => Promise<ExportFailure | null>
}

const optionClass =
  "flex h-9 flex-1 items-center justify-center rounded-lg text-sm font-medium text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-elevated aria-pressed:text-copy-primary aria-pressed:shadow-card"

/**
 * "Export image" (spec 43, from the workspace menu): PNG or SVG of the whole
 * diagram in the current theme, with padding, on the canvas background or
 * transparent.
 */
export function ExportImageDialog({ open, onOpenChange, onExport }: ExportImageDialogProps) {
  const t = useTranslations("editor.export")
  const tCommon = useTranslations("common")
  const [format, setFormat] = useState<ExportFormat>("png")
  const [transparent, setTransparent] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [failure, setFailure] = useState<ExportFailure | null>(null)

  function handleOpenChange(next: boolean) {
    if (isExporting) return
    setFailure(null)
    onOpenChange(next)
  }

  async function handleExport() {
    setIsExporting(true)
    setFailure(null)
    const result = await onExport({ format, transparent })
    setIsExporting(false)
    if (result) setFailure(result)
    else onOpenChange(false)
  }

  return (
    <EditorDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("title")}
      description={t("description")}
      footer={
        <>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            {tCommon("cancel")}
          </Button>
          <Button
            className={dialogPrimaryAction}
            disabled={isExporting}
            onClick={() => void handleExport()}
          >
            {isExporting ? <Loader2 className="animate-spin" /> : <Download />}
            {t("export", { format: format.toUpperCase() })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span id="export-format-label" className="kicker">
            {t("format")}
          </span>
          <div
            role="group"
            aria-labelledby="export-format-label"
            className="flex rounded-xl border border-surface-border bg-subtle/60 p-0.5"
          >
            {EXPORT_FORMATS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={format === option}
                onClick={() => setFormat(option)}
                className={optionClass}
              >
                {t(`formats.${option}`)}
              </button>
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-copy-secondary">
          <input
            type="checkbox"
            checked={transparent}
            onChange={(event) => setTransparent(event.target.checked)}
            className="size-4 rounded accent-(--accent-primary)"
          />
          {t("transparent")}
        </label>
        {failure && (
          <p role="alert" className={cn("rounded-xl bg-error-soft px-3 py-2 text-sm text-error")}>
            {t(`errors.${failure}`)}
          </p>
        )}
      </div>
    </EditorDialog>
  )
}
