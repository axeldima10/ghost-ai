"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { excalifont } from "@/app/fonts/excalifont"
import { AiSidebar } from "@/components/editor/ai-sidebar"
import { CanvasRoom } from "@/components/editor/canvas-room"
import type { CollaborativeCanvasHandle } from "@/components/editor/collaborative-canvas"
import { ShareDialog } from "@/components/editor/share-dialog"
import { StarterTemplatesModal } from "@/components/editor/starter-templates-modal"
import { WorkspaceActionsIsland } from "@/components/editor/workspace-actions-island"
import { WorkspaceTitleIsland } from "@/components/editor/workspace-title-island"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"
import { useLocalizeTemplate } from "@/hooks/use-localize-template"
import { usePendingStart } from "@/hooks/use-pending-start"
import { useShareDialog } from "@/hooks/use-share-dialog"
import { templateOf } from "@/lib/starter-templates"
import { cn } from "@/lib/utils"
import type { ProjectSummary } from "@/types/project"

interface WorkspaceShellProps {
  /** The open project; its ID is the Liveblocks room ID. */
  project: ProjectSummary
  /** Whether the signed-in user owns the project (else a collaborator). */
  isOwner: boolean
}

/**
 * Side islands (top row): never wider than the space beside the centered
 * tool bar on md+ screens (about 29rem wide), so nothing overlaps. Below `md`
 * the tool bar is the bottom bar and the two islands share the top row.
 */
const SIDE_ISLAND = "pointer-events-auto min-w-0 md:max-w-[calc(50%-15.25rem)]"

/**
 * Workspace layout: the canvas fills the viewport and the chrome floats over
 * it as glass islands (Excalidraw-style). Top-left: menu, project name, save
 * status. Top-center: the tool bar; bottom-left: zoom and history;
 * bottom-right: help (all three in `CanvasView`). Top-right: presence, Share
 * and the AI button; the AI sidebar floats on the right.
 */
export function WorkspaceShell({ project, isOwner }: WorkspaceShellProps) {
  const [isAiOpen, setIsAiOpen] = useState(false)
  const aiToggleRef = useRef<HTMLButtonElement>(null)
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false)
  const canvasRef = useRef<CollaborativeCanvasHandle>(null)
  const share = useShareDialog(project.id, isOwner)
  // Null until the room and the saved canvas have loaded.
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null)
  // A project created from the home may ask for a first step: a starter
  // template (imported once the canvas has loaded) or a prompt for the AI
  // (sent by the AI sidebar once the room is connected; the sidebar opens).
  const { pending, clear: clearPending } = usePendingStart(project.id)
  const pendingPrompt = pending?.kind === "prompt" ? pending.prompt : null
  const isCanvasReady = saveStatus !== null
  const localizeTemplate = useLocalizeTemplate()

  useEffect(() => {
    if (pending?.kind !== "template" || !isCanvasReady) return
    const template = templateOf(pending.templateId)
    if (template) {
      canvasRef.current?.importTemplate(template, localizeTemplate(template), "replace")
    }
    clearPending()
  }, [pending, isCanvasReady, clearPending, localizeTemplate])

  const takePendingPrompt = useCallback(() => {
    clearPending()
    setIsAiOpen(true)
  }, [clearPending])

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
    // `overflow-clip`, not `overflow-hidden`: clipped but not a scroll
    // container, so nothing (focus, scrollIntoView) can shift the chrome and
    // canvas sideways toward the off-screen panels.
    <div className={cn("relative h-dvh overflow-clip bg-page", excalifont.variable)}>
      <CanvasRoom
        roomId={project.id}
        canvasRef={canvasRef}
        onSaveStatusChange={setSaveStatus}
      >
        <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex items-start justify-between gap-3">
          <WorkspaceTitleIsland
            project={project}
            isOwner={isOwner}
            saveStatus={saveStatus}
            onSaveNow={() => canvasRef.current?.saveNow()}
            onOpenTemplates={() => setIsTemplatesOpen(true)}
            className={SIDE_ISLAND}
          />
          <WorkspaceActionsIsland
            onShare={share.open}
            isAiOpen={isAiOpen}
            onToggleAi={() => (isAiOpen ? closeAi() : setIsAiOpen(true))}
            aiToggleRef={aiToggleRef}
            className={`shrink-0 ${SIDE_ISLAND}`}
          />
        </div>
        <AiSidebar
          projectId={project.id}
          getCanvasSnapshot={getCanvasSnapshot}
          isOpen={isAiOpen || pendingPrompt !== null}
          onClose={closeAi}
          pendingPrompt={pendingPrompt}
          onTakePendingPrompt={takePendingPrompt}
        />
      </CanvasRoom>
      <ShareDialog projectName={project.name} share={share} />
      <StarterTemplatesModal
        open={isTemplatesOpen}
        onOpenChange={setIsTemplatesOpen}
        onImport={(template, mode) => {
          // Empty until the room has loaded the canvas.
          const canvas = canvasRef.current
          if (!canvas || !isCanvasReady) return false
          canvas.importTemplate(template, localizeTemplate(template), mode)
          return true
        }}
      />
    </div>
  )
}
