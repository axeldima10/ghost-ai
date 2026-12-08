"use client"

import { useState } from "react"

import { FileText, Folder, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog } from "@/components/editor/editor-dialog"
import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { SpecMarkdown } from "@/components/editor/spec-markdown"
import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useBuildPackFile, useBuildPackFileList } from "@/hooks/use-build-pack-files"
import { cn } from "@/lib/utils"
import type { BuildPackSummary } from "@/types/build-pack"

interface BuildPackPreviewDialogProps {
  open: boolean
  projectId: string
  /** The pack to show; kept while the dialog animates closed. */
  pack: BuildPackSummary | null
  downloadUrl: string | null
  /** Formatted creation date shown under the title. */
  createdLabel: string | null
  onClose: () => void
}

/**
 * A build pack's preview (spec 46): the file tree on the left, the selected
 * file rendered on the right with the Markdown renderer, "To define" lines
 * highlighted. Files are read through the files route, from the same zip
 * the download serves.
 */
export function BuildPackPreviewDialog({
  open,
  projectId,
  pack,
  downloadUrl,
  createdLabel,
  onClose,
}: BuildPackPreviewDialogProps) {
  const t = useTranslations()
  return (
    <EditorDialog
      open={open && pack !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={pack?.fileName ?? t("buildPacks.previewDialog.fallbackTitle")}
      description={createdLabel ? t("buildPacks.previewDialog.generatedAt", { date: createdLabel }) : undefined}
      contentClassName="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-5xl"
      footer={
        pack &&
        downloadUrl && (
          <>
            <DialogClose render={<Button variant="outline" />}>{t("common.close")}</DialogClose>
            <SpecDownloadButton
              href={downloadUrl}
              fileName={pack.fileName}
              label={t("buildPacks.download")}
              variant="default"
              className="bg-ai text-white hover:bg-ai/80"
            />
          </>
        )
      }
    >
      {/* The popup unmounts once closed, which drops the fetched files. */}
      {pack && <PreviewBody projectId={projectId} packId={pack.id} />}
    </EditorDialog>
  )
}

/** Paths grouped by folder, folders in the order their first file appears. */
function groupByFolder(paths: readonly string[]): { folder: string; files: string[] }[] {
  const groups = new Map<string, string[]>()
  for (const path of paths) {
    const slash = path.lastIndexOf("/")
    const folder = slash === -1 ? "" : path.slice(0, slash)
    groups.set(folder, [...(groups.get(folder) ?? []), path])
  }
  return [...groups].map(([folder, files]) => ({ folder, files }))
}

function PreviewBody({ projectId, packId }: { projectId: string; packId: string }) {
  const t = useTranslations("buildPacks.previewDialog")
  const { files, isLoading, error } = useBuildPackFileList(projectId, packId)
  const [chosen, setChosen] = useState<string | null>(null)
  const selected = chosen ?? files?.[0] ?? null

  if (isLoading) {
    return (
      <p role="status" className="flex items-center gap-2 py-8 text-sm text-copy-muted">
        <Loader2 className="size-4 animate-spin" />
        {t("listLoading")}
      </p>
    )
  }
  if (error || !files) {
    return (
      <p role="alert" className="py-8 text-sm text-error">
        {error === "notFound" ? t("notFound") : t("loadFailed")}
      </p>
    )
  }

  return (
    <div className="flex min-h-0 flex-col gap-3 sm:flex-row">
      <nav aria-label={t("filesLabel")} className="shrink-0 sm:w-64">
        <ScrollArea className="max-h-40 rounded-2xl border border-surface-border bg-subtle/40 sm:h-[60vh] sm:max-h-none">
          <ul className="flex flex-col gap-0.5 p-1.5">
            {groupByFolder(files).map(({ folder, files: folderFiles }) => (
              <li key={folder || "/"}>
                {folder && (
                  <span className="flex items-center gap-1.5 px-2 pt-2 pb-1 text-[11px] font-medium text-copy-faint">
                    <Folder className="size-3" aria-hidden />
                    {folder}/
                  </span>
                )}
                <ul className="flex flex-col gap-0.5">
                  {folderFiles.map((path) => (
                    <li key={path}>
                      <button
                        type="button"
                        aria-current={path === selected ? "true" : undefined}
                        onClick={() => setChosen(path)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-copy-secondary outline-none transition-colors hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50",
                          folder && "pl-5",
                          path === selected && "bg-elevated font-medium text-copy-primary shadow-card",
                        )}
                      >
                        <FileText className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{path.slice(folder ? folder.length + 1 : 0)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <p className="text-[11px] text-copy-faint">{t("toDefineHint")}</p>
        {selected && <FileView key={selected} projectId={projectId} packId={packId} path={selected} />}
      </div>
    </div>
  )
}

function FileView({ projectId, packId, path }: { projectId: string; packId: string; path: string }) {
  const t = useTranslations("buildPacks.previewDialog")
  const { markdown, isLoading, error } = useBuildPackFile(projectId, packId, path)
  return (
    <ScrollArea className="-mx-2 h-[50vh] min-h-0 shrink sm:h-[60vh]">
      <section aria-label={path} className="px-2">
        <p className="mb-2 font-mono text-[11px] text-copy-faint">{path}</p>
        {isLoading && (
          <p role="status" className="flex items-center gap-2 py-8 text-sm text-copy-muted">
            <Loader2 className="size-4 animate-spin" />
            {t("loading")}
          </p>
        )}
        {error && (
          <p role="alert" className="py-8 text-sm text-error">
            {error === "notFound" ? t("notFound") : t("loadFailed")}
          </p>
        )}
        {markdown !== null &&
          (markdown.trim() ? (
            <SpecMarkdown markdown={markdown} highlightToDefine />
          ) : (
            <p className="py-8 text-sm text-copy-muted">{t("empty")}</p>
          ))}
      </section>
    </ScrollArea>
  )
}
