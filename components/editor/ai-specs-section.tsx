"use client"

import { useRef, useState } from "react"

import { FileText, Loader2, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { SpecPreviewDialog } from "@/components/editor/spec-preview-dialog"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { Button } from "@/components/ui/button"
import { useLocalDateFormat } from "@/hooks/use-local-date-format"
import { useProjectSpecs } from "@/hooks/use-project-specs"
import type { SpecRun } from "@/hooks/use-spec-run"
import { specDownloadUrl } from "@/lib/spec-routes"
import type { ProjectSpecSummary } from "@/types/spec"

interface AiSpecsSectionProps {
  projectId: string
  /** Owned by the sidebar, so a run is followed across tab switches. */
  specRun: SpecRun
  /** A spec to open in the preview as soon as it is listed (spec 43). */
  previewSpecId?: string | null
}

/**
 * The Docs tab's "Technical specs" section (spec 46; the Specs tab before):
 * the generate action and the project's generated specs. A spec opens in a
 * preview modal; each one can be downloaded from the list or the modal. The
 * list reloads every time the tab is opened and when a spec run ends.
 * Without an AI connection the panel shows "Connect your AI" instead of the
 * generate actions.
 */
export function AiSpecsSection({
  projectId,
  specRun,
  previewSpecId = null,
}: AiSpecsSectionProps) {
  const t = useTranslations("specs")
  const dateFormat = useLocalDateFormat()
  const { specs, isLoading, hasError, reload } = useProjectSpecs(
    projectId,
    specRun.endedRunId,
  )
  const [selected, setSelected] = useState<ProjectSpecSummary | null>(null)
  // Without an AI connection, "Connect your AI" replaces Generate (spec 45).
  const { isDisconnected } = useAiConnection()
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const generateRef = useRef<HTMLButtonElement>(null)

  function openPreview(spec: ProjectSpecSummary) {
    setSelected(spec)
    setIsPreviewOpen(true)
  }

  // "Spec ready — Open": open that spec once the list holds it (once).
  const [openedPreviewId, setOpenedPreviewId] = useState<string | null>(null)
  if (previewSpecId && previewSpecId !== openedPreviewId) {
    const spec = specs.find((item) => item.id === previewSpecId)
    if (spec) {
      setOpenedPreviewId(previewSpecId)
      setSelected(spec)
      setIsPreviewOpen(true)
    }
  }

  return (
    <section aria-labelledby="docs-specs-heading" className="flex flex-col gap-3">
      <h3 id="docs-specs-heading" className="kicker px-1">
        {t("sectionTitle")}
      </h3>
      {isDisconnected && !specRun.isRunning ? null : (
        <div className="flex flex-col gap-1">
          <Button
            ref={generateRef}
            className="w-full bg-brand text-on-brand hover:bg-brand/90"
            disabled={specRun.isRunning}
            onClick={() => void specRun.start()}
          >
            {specRun.isRunning ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {specRun.isRunning ? t("generating") : t("generate")}
          </Button>
          {/* Model and effort of the next spec (spec 45a). */}
          <AiModelMenu returnFocusRef={generateRef} side="bottom" className="-ml-1" />
        </div>
      )}
      {specRun.isRunning && specRun.statusText && (
        <p role="status" className="px-1 text-xs text-ai-text">
          {specRun.statusText}
        </p>
      )}
      {specRun.error && (
        <p role="alert" className="px-1 text-xs text-error">
          {specRun.error}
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
        ) : isLoading && specs.length === 0 ? (
          <p
            role="status"
            className="flex items-center gap-2 px-1 py-2 text-xs text-copy-muted"
          >
            <Loader2 className="size-3.5 animate-spin" />
            {t("loading")}
          </p>
        ) : specs.length === 0 ? (
          <p className="px-1 py-2 text-xs text-copy-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5" aria-label={t("listLabel")}>
            {specs.map((spec) => (
              <li
                key={spec.id}
                className="flex items-center gap-1 rounded-xl border border-surface-border bg-elevated pr-1 transition-colors hover:bg-subtle"
              >
                <button
                  type="button"
                  onClick={() => openPreview(spec)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-ai/15 text-ai-text">
                    <FileText className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-copy-primary">
                      {spec.fileName}
                    </span>
                    <time
                      dateTime={spec.createdAt}
                      title={dateFormat.fullDateTime(new Date(spec.createdAt))}
                      className="block truncate text-[11px] text-copy-faint"
                    >
                      {dateFormat.relative(new Date(spec.createdAt))}
                    </time>
                  </span>
                </button>
                <SpecDownloadButton
                  href={specDownloadUrl(projectId, spec.id)}
                  fileName={spec.fileName}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <SpecPreviewDialog
        open={isPreviewOpen}
        spec={selected}
        downloadUrl={selected ? specDownloadUrl(projectId, selected.id) : null}
        createdLabel={
          selected ? dateFormat.fullDateTime(new Date(selected.createdAt)) : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </section>
  )
}
