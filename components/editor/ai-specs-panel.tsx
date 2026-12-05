"use client"

import { useState } from "react"

import { FileText, Loader2, Sparkles } from "lucide-react"

import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { SpecPreviewDialog } from "@/components/editor/spec-preview-dialog"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useProjectSpecs } from "@/hooks/use-project-specs"
import type { SpecRun } from "@/hooks/use-spec-run"
import { specDownloadUrl } from "@/lib/spec-routes"
import type { ProjectSpecSummary } from "@/types/spec"

interface AiSpecsPanelProps {
  projectId: string
  /** Owned by the sidebar, so a run is followed across tab switches. */
  specRun: SpecRun
}

const createdAtFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
})

function formatCreatedAt(spec: ProjectSpecSummary): string {
  return createdAtFormat.format(new Date(spec.createdAt))
}

/**
 * Specs tab: the generate action and the project's generated specs. A spec
 * opens in a preview modal; each one can be downloaded from the list or the
 * modal. The list reloads every time the tab is opened and when a spec run
 * ends.
 */
export function AiSpecsPanel({ projectId, specRun }: AiSpecsPanelProps) {
  const { specs, isLoading, error, reload } = useProjectSpecs(
    projectId,
    specRun.endedRunId,
  )
  const [selected, setSelected] = useState<ProjectSpecSummary | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  function openPreview(spec: ProjectSpecSummary) {
    setSelected(spec)
    setIsPreviewOpen(true)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <Button
        className="w-full bg-ai text-white hover:bg-ai/80"
        disabled={specRun.isRunning}
        onClick={() => void specRun.start()}
      >
        {specRun.isRunning ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {specRun.isRunning ? "Generating Spec…" : "Generate Spec"}
      </Button>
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

      <ScrollArea className="min-h-0 flex-1">
        {error ? (
          <div role="alert" className="flex flex-col items-start gap-2 px-1 py-2">
            <p className="text-xs text-error">{error}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : isLoading && specs.length === 0 ? (
          <p
            role="status"
            className="flex items-center gap-2 px-1 py-2 text-xs text-copy-muted"
          >
            <Loader2 className="size-3.5 animate-spin" />
            Loading specs…
          </p>
        ) : specs.length === 0 ? (
          <p className="px-1 py-2 text-xs text-copy-muted">
            No specs yet. Generated specs appear here.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5" aria-label="Generated specs">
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
                      className="block truncate text-[11px] text-copy-faint"
                    >
                      {formatCreatedAt(spec)}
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
      </ScrollArea>

      <SpecPreviewDialog
        open={isPreviewOpen}
        spec={selected}
        downloadUrl={selected ? specDownloadUrl(projectId, selected.id) : null}
        createdLabel={selected ? formatCreatedAt(selected) : null}
        onClose={() => setIsPreviewOpen(false)}
      />
    </div>
  )
}
