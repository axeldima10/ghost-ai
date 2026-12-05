"use client"

import { useCallback, useRef, useState } from "react"

import { LayoutTemplate, Share2, Sparkles } from "lucide-react"

import { AiSidebar } from "@/components/editor/ai-sidebar"
import { CanvasRoom } from "@/components/editor/canvas-room"
import type { CollaborativeCanvasHandle } from "@/components/editor/collaborative-canvas"
import { EditorShell } from "@/components/editor/editor-shell"
import { SaveStatusButton } from "@/components/editor/save-status-button"
import { ShareDialog } from "@/components/editor/share-dialog"
import { StarterTemplatesModal } from "@/components/editor/starter-templates-modal"
import { Button } from "@/components/ui/button"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"
import { useShareDialog } from "@/hooks/use-share-dialog"
import { cn } from "@/lib/utils"
import type { EditorProjects, ProjectSummary } from "@/types/project"

interface WorkspaceShellProps extends EditorProjects {
  /** The open project; its ID is the Liveblocks room ID. */
  project: ProjectSummary
  /** Whether the signed-in user owns the project (else a collaborator). */
  isOwner: boolean
}

/** Workspace layout: editor chrome plus the canvas area and the AI sidebar. */
export function WorkspaceShell({
  project,
  isOwner,
  ...projects
}: WorkspaceShellProps) {
  const [isAiOpen, setIsAiOpen] = useState(false)
  const aiToggleRef = useRef<HTMLButtonElement>(null)
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false)
  const canvasRef = useRef<CollaborativeCanvasHandle>(null)
  const share = useShareDialog(project.id, isOwner)
  // Null until the room and the saved canvas have loaded.
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null)
  const getCanvasSnapshot = useCallback(
    () => canvasRef.current?.getSnapshot() ?? null,
    [],
  )

  function closeAi() {
    // Move focus out first: the sidebar becomes inert once closed.
    aiToggleRef.current?.focus()
    setIsAiOpen(false)
  }

  return (
    <EditorShell
      {...projects}
      navbarCenter={
        <h1 className="truncate text-sm font-medium text-copy-primary">
          {project.name}
        </h1>
      }
      navbarActions={
        <>
          <SaveStatusButton
            status={saveStatus ?? "idle"}
            disabled={saveStatus === null}
            onSave={() => canvasRef.current?.saveNow()}
          />
          <Button variant="outline" onClick={() => setIsTemplatesOpen(true)}>
            <LayoutTemplate />
            <span className="max-sm:sr-only">Templates</span>
          </Button>
          <Button variant="outline" onClick={share.open}>
            <Share2 />
            <span className="max-sm:sr-only">Share</span>
          </Button>
          <Button
            ref={aiToggleRef}
            variant="ghost"
            size="icon-lg"
            onClick={() => setIsAiOpen((open) => !open)}
            aria-label={isAiOpen ? "Close AI sidebar" : "Open AI sidebar"}
            aria-expanded={isAiOpen}
            aria-controls="ai-sidebar"
            className={cn(isAiOpen && "bg-subtle text-ai-text")}
          >
            <Sparkles className="size-5" />
          </Button>
        </>
      }
    >
      <CanvasRoom
        roomId={project.id}
        canvasRef={canvasRef}
        onSaveStatusChange={setSaveStatus}
      >
        <AiSidebar
          projectId={project.id}
          getCanvasSnapshot={getCanvasSnapshot}
          isOpen={isAiOpen}
          onClose={closeAi}
        />
      </CanvasRoom>
      <ShareDialog projectName={project.name} share={share} />
      <StarterTemplatesModal
        open={isTemplatesOpen}
        onOpenChange={setIsTemplatesOpen}
        onImport={(template) => {
          // Empty until the room has loaded the canvas.
          const canvas = canvasRef.current
          if (!canvas) return false
          canvas.loadTemplate(template)
          return true
        }}
      />
    </EditorShell>
  )
}
