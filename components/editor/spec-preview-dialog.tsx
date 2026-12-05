"use client"

import { Loader2 } from "lucide-react"

import { EditorDialog } from "@/components/editor/editor-dialog"
import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { SpecMarkdown } from "@/components/editor/spec-markdown"
import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useSpecContent } from "@/hooks/use-spec-content"
import type { ProjectSpecSummary } from "@/types/spec"

interface SpecPreviewDialogProps {
  open: boolean
  /** The spec to show; kept while the dialog animates closed. */
  spec: ProjectSpecSummary | null
  /** Its download endpoint; also where the preview reads the content. */
  downloadUrl: string | null
  /** Formatted creation date shown under the title. */
  createdLabel: string | null
  onClose: () => void
}

/**
 * Modal preview of a spec rendered as Markdown, with download and close
 * actions. Escape, the close button and a backdrop click all close it.
 */
export function SpecPreviewDialog({
  open,
  spec,
  downloadUrl,
  createdLabel,
  onClose,
}: SpecPreviewDialogProps) {
  return (
    <EditorDialog
      open={open && spec !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={spec?.fileName ?? "Spec"}
      description={createdLabel ? `Generated ${createdLabel}` : undefined}
      // A column capped at the viewport: the body (60vh at most) shrinks so
      // the header and footer stay on screen and only the body scrolls.
      contentClassName="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-3xl"
      footer={
        spec &&
        downloadUrl && (
          <>
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            <SpecDownloadButton
              href={downloadUrl}
              fileName={spec.fileName}
              label="Download"
              variant="default"
              className="bg-ai text-white hover:bg-ai/80"
            />
          </>
        )
      }
    >
      {/* The popup unmounts once closed, which drops the fetched content. */}
      {downloadUrl && <SpecPreviewBody url={downloadUrl} />}
    </EditorDialog>
  )
}

function SpecPreviewBody({ url }: { url: string }) {
  const { markdown, isLoading, error } = useSpecContent(url)

  return (
    <ScrollArea className="-mx-2 h-[60vh] min-h-0 shrink">
      <div className="px-2">
        {isLoading && (
          <p
            role="status"
            className="flex items-center gap-2 py-8 text-sm text-copy-muted"
          >
            <Loader2 className="size-4 animate-spin" />
            Loading spec…
          </p>
        )}
        {error && (
          <p role="alert" className="py-8 text-sm text-error">
            {error}
          </p>
        )}
        {markdown !== null &&
          (markdown.trim() ? (
            <SpecMarkdown markdown={markdown} />
          ) : (
            <p className="py-8 text-sm text-copy-muted">This spec is empty.</p>
          ))}
      </div>
    </ScrollArea>
  )
}
