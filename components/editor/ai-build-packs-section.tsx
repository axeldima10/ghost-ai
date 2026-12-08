"use client"

import { useState } from "react"

import { Eye, Loader2, Package, PackagePlus } from "lucide-react"
import { useTranslations } from "next-intl"

import { BuildPackDialog } from "@/components/editor/build-pack-dialog"
import { BuildPackPreviewDialog } from "@/components/editor/build-pack-preview-dialog"
import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"
import type { BuildPackRun } from "@/hooks/use-build-pack-run"
import { useLocalDateFormat } from "@/hooks/use-local-date-format"
import { useProjectBuildPacks } from "@/hooks/use-project-build-packs"
import type { BuildPackAnswers } from "@/lib/build-pack-input"
import { buildPackDownloadUrl } from "@/lib/build-pack-routes"
import type { BuildPackSummary } from "@/types/build-pack"

interface AiBuildPacksSectionProps {
  projectId: string
  /** Owned by the sidebar, so a run is followed across tab switches. */
  buildPackRun: BuildPackRun
  /** Reads the questionnaire's starting answers. */
  loadAnswers: () => Promise<BuildPackAnswers>
  /** Whether the questionnaire is open (the palette can open it). */
  isQuestionnaireOpen: boolean
  onQuestionnaireOpenChange: (open: boolean) => void
  /** A pack to open in the preview as soon as it is listed ("Build pack ready — Open"). */
  previewPackId?: string | null
}

/**
 * The Docs tab's "Build packs" section (spec 46): "Generate build pack"
 * (opens the questionnaire), the run's status line, and the project's
 * packs (date, layout, file count, Download (.zip) and Preview).
 */
export function AiBuildPacksSection({
  projectId,
  buildPackRun,
  loadAnswers,
  isQuestionnaireOpen,
  onQuestionnaireOpenChange,
  previewPackId = null,
}: AiBuildPacksSectionProps) {
  const t = useTranslations("buildPacks")
  const dateFormat = useLocalDateFormat()
  const { isDisconnected } = useAiConnection()
  const { buildPacks, isLoading, hasError, reload } = useProjectBuildPacks(projectId, buildPackRun.endedRunId)
  const [selected, setSelected] = useState<BuildPackSummary | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  function openPreview(pack: BuildPackSummary) {
    setSelected(pack)
    setIsPreviewOpen(true)
  }

  // "Build pack ready — Open": open that pack once the list holds it (once).
  const [openedPreviewId, setOpenedPreviewId] = useState<string | null>(null)
  if (previewPackId && previewPackId !== openedPreviewId) {
    const pack = buildPacks.find((item) => item.id === previewPackId)
    if (pack) {
      setOpenedPreviewId(previewPackId)
      setSelected(pack)
      setIsPreviewOpen(true)
    }
  }

  return (
    <section aria-labelledby="docs-build-packs-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 px-1">
        <h3 id="docs-build-packs-heading" className="kicker">
          {t("sectionTitle")}
        </h3>
        <p className="text-xs text-copy-muted">{t("intro")}</p>
      </div>
      {isDisconnected && !buildPackRun.isRunning ? null : (
        <Button
          variant="outline"
          className="w-full"
          disabled={buildPackRun.isRunning}
          onClick={() => onQuestionnaireOpenChange(true)}
        >
          {buildPackRun.isRunning ? <Loader2 className="animate-spin" /> : <PackagePlus />}
          {buildPackRun.isRunning ? t("generating") : t("generate")}
        </Button>
      )}
      {buildPackRun.isRunning && buildPackRun.statusText && (
        <p role="status" className="px-1 text-xs text-ai-text">
          {buildPackRun.statusText}
        </p>
      )}
      {buildPackRun.error && !isQuestionnaireOpen && (
        <p role="alert" className="px-1 text-xs text-error">
          {buildPackRun.error}
        </p>
      )}

      <div>
        {hasError ? (
          <div role="alert" className="flex flex-col items-start gap-2 px-1 py-2">
            <p className="text-xs text-error">{t("loadFailed")}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              {t("retry")}
            </Button>
          </div>
        ) : isLoading && buildPacks.length === 0 ? (
          <p role="status" className="flex items-center gap-2 px-1 py-2 text-xs text-copy-muted">
            <Loader2 className="size-3.5 animate-spin" />
            {t("loading")}
          </p>
        ) : buildPacks.length === 0 ? (
          <p className="px-1 py-2 text-xs text-copy-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5" aria-label={t("listLabel")}>
            {buildPacks.map((pack) => {
              const created = new Date(pack.createdAt)
              return (
                <li
                  key={pack.id}
                  className="flex items-center gap-1 rounded-xl border border-surface-border bg-elevated pr-1 transition-colors hover:bg-subtle"
                >
                  <button
                    type="button"
                    onClick={() => openPreview(pack)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-brand-ink">
                      <Package className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <time
                        dateTime={pack.createdAt}
                        title={dateFormat.fullDateTime(created)}
                        className="block truncate text-xs font-medium text-copy-primary"
                      >
                        {dateFormat.relative(created)}
                      </time>
                      <span className="block truncate text-[11px] text-copy-faint">
                        {t(`layouts.${pack.layout}`)} · {t("fileCount", { count: pack.fileCount })}
                      </span>
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => openPreview(pack)}
                    aria-label={t("previewNamed", { date: dateFormat.fullDateTime(created) })}
                    title={t("preview")}
                  >
                    <Eye />
                  </Button>
                  <SpecDownloadButton href={buildPackDownloadUrl(projectId, pack.id)} fileName={pack.fileName} />
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <BuildPackDialog
        open={isQuestionnaireOpen}
        onOpenChange={onQuestionnaireOpenChange}
        loadAnswers={loadAnswers}
        onGenerate={buildPackRun.start}
      />
      <BuildPackPreviewDialog
        open={isPreviewOpen}
        projectId={projectId}
        pack={selected}
        downloadUrl={selected ? buildPackDownloadUrl(projectId, selected.id) : null}
        createdLabel={selected ? dateFormat.fullDateTime(new Date(selected.createdAt)) : null}
        onClose={() => setIsPreviewOpen(false)}
      />
    </section>
  )
}
