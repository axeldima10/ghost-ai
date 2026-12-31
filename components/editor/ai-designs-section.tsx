"use client"

import { useState } from "react"

import { GitBranch, Loader2, Sparkles, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { DesignStatusLine } from "@/components/editor/design-status"
import { useProjectDesigns } from "@/components/editor/project-designs"
import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"
import { requestApi } from "@/lib/api-client"
import { unconnectedSteps } from "@/lib/lld/flows"
import { allDesignsExportUrl, designUrl } from "@/lib/lld/routes"

/**
 * The Docs tab's "Low-level design" section (spec 53): how many components
 * are designed and how many are out of date, "Design components…", the
 * components with their status (click opens the design view), the flows,
 * the removed components (delete), and Download all (.md).
 */
export function AiDesignsSection() {
  const t = useTranslations("designs.section")
  const designs = useProjectDesigns()
  const { isDisconnected } = useAiConnection()
  const [deleting, setDeleting] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  if (!designs) return null
  const { counts, run, list } = designs
  const hasAny = list.components.length > 0

  async function deleteRemoved(designId: string) {
    if (!designs) return
    setDeleting(designId)
    setDeleteError(null)
    try {
      await requestApi(designUrl(designs.projectId, designId), { method: "DELETE" })
      designs.reload()
    } catch {
      setDeleteError(t("deleteFailed"))
    } finally {
      setDeleting(null)
    }
  }

  return (
    <section aria-labelledby="docs-designs-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 px-1">
        <h3 id="docs-designs-heading" className="kicker">
          {t("title")}
        </h3>
        <p className="text-xs text-copy-muted">
          {counts.designable === 0
            ? t("intro")
            : t("summary", { designed: counts.designed, total: counts.designable }) +
              (counts.stale > 0 ? ` · ${t("staleCount", { count: counts.stale })}` : "")}
        </p>
      </div>
      {isDisconnected && !run.isRunning ? null : (
        <Button
          variant="outline"
          className="w-full"
          disabled={run.isRunning || counts.designable === 0}
          onClick={designs.openDialog}
        >
          {run.isRunning ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {run.isRunning ? t("designing") : t("designComponents")}
        </Button>
      )}
      {run.isRunning && run.statusText ? (
        <p role="status" className="px-1 text-xs text-ai-text">
          {run.statusText}
        </p>
      ) : null}
      {run.error && !run.isRunning && !designs.isDialogOpen ? (
        <p role="alert" className="px-1 text-xs text-error">
          {run.error}
        </p>
      ) : null}

      {designs.hasError ? (
        <div role="alert" className="flex flex-col items-start gap-2 px-1 py-2">
          <p className="text-xs text-error">{t("loadFailed")}</p>
          <Button variant="outline" size="sm" onClick={designs.reload}>
            {t("retry")}
          </Button>
        </div>
      ) : designs.isLoading && !hasAny ? (
        <p role="status" className="flex items-center gap-2 px-1 py-2 text-xs text-copy-muted">
          <Loader2 className="size-3.5 animate-spin" />
          {t("loading")}
        </p>
      ) : designs.designable.length === 0 ? (
        <p className="px-1 py-2 text-xs text-copy-muted">{t("noComponents")}</p>
      ) : (
        <ul className="flex flex-col gap-1" aria-label={t("listLabel")}>
          {designs.designable.map((component) => {
            const status = designs.statusOf(component.id)
            return (
              <li key={component.id}>
                <button
                  type="button"
                  disabled={!status.summary}
                  onClick={() => designs.openDesign(component.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-surface-border bg-elevated p-2 text-left outline-none transition-colors enabled:hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-subtle">
                    {component.kind ? <ComponentIcon kind={component.kind} tech={component.tech} className="size-3.5" /> : null}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-medium text-copy-primary">{component.name}</span>
                    <DesignStatusLine status={status} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {designs.flows && designs.flows.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="px-1 text-xs font-medium text-copy-secondary">{t("flowsTitle")}</h4>
          <ul className="flex flex-col gap-1" aria-label={t("flowsTitle")}>
            {designs.flows.map((flow) => {
              const missing = unconnectedSteps(flow)
              return (
                <li
                  key={flow.key}
                  className="flex items-center gap-2 rounded-xl border border-surface-border bg-elevated px-2.5 py-1.5"
                >
                  <GitBranch aria-hidden className="size-3.5 shrink-0 text-copy-muted" />
                  <span className="min-w-0 flex-1 truncate text-xs text-copy-primary">{flow.name}</span>
                  <span className="shrink-0 text-[11px] text-copy-faint tabular-nums">
                    {t("flowSteps", { count: flow.steps.length })}
                  </span>
                  {missing > 0 ? (
                    <span className="shrink-0 text-[11px] text-warning">{t("flowUnconnected", { count: missing })}</span>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : designs.flowsFailed ? (
        <p className="px-1 text-xs text-error">{t("flowsFailed")}</p>
      ) : null}

      {designs.removed.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="px-1 text-xs font-medium text-copy-secondary">{t("removedTitle")}</h4>
          <p className="px-1 text-[11px] text-copy-muted">{t("removedIntro")}</p>
          <ul className="flex flex-col gap-1" aria-label={t("removedTitle")}>
            {designs.removed.map((summary) => {
              const name = summary.basis?.label || summary.nodeId
              return (
                <li
                  key={summary.designId}
                  className="flex items-center gap-1 rounded-xl border border-dashed border-surface-border pr-1"
                >
                  <button
                    type="button"
                    onClick={() => designs.openDesign(summary.nodeId)}
                    className="min-w-0 flex-1 truncate rounded-xl p-2 text-left text-xs text-copy-secondary outline-none hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {name}
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={deleting === summary.designId}
                    onClick={() => void deleteRemoved(summary.designId)}
                    aria-label={t("deleteRemoved", { name })}
                    title={t("deleteRemoved", { name })}
                    className="hover:bg-error-soft hover:text-error"
                  >
                    {deleting === summary.designId ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  </Button>
                </li>
              )
            })}
          </ul>
          {deleteError ? (
            <p role="alert" className="px-1 text-xs text-error">
              {deleteError}
            </p>
          ) : null}
        </div>
      ) : null}

      {hasAny ? (
        <SpecDownloadButton
          href={allDesignsExportUrl(designs.projectId)}
          fileName="low-level-design.md"
          label={t("downloadAll")}
          variant="outline"
          size="sm"
          className="self-start"
        />
      ) : null}
    </section>
  )
}
