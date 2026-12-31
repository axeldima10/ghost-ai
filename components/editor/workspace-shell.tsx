"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { excalifont } from "@/app/fonts/excalifont"
import { AiSidebar, type AiSidebarRequest } from "@/components/editor/ai-sidebar"
import { CanvasRoom } from "@/components/editor/canvas-room"
import { CoachMarks } from "@/components/editor/coach-marks"
import { DesignRunDialog } from "@/components/editor/design-run-dialog"
import { DesignView } from "@/components/editor/design-view"
import type { CollaborativeCanvasHandle } from "@/components/editor/collaborative-canvas"
import { ExportAnimationDialog } from "@/components/editor/export-animation-dialog"
import { ExportImageDialog, type ExportFailure } from "@/components/editor/export-image-dialog"
import { PlayMode } from "@/components/editor/play-mode"
import { DesignReadyToast, ProjectDesignsProvider, useProjectDesigns } from "@/components/editor/project-designs"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { ShareDialog } from "@/components/editor/share-dialog"
import { ShortcutsDialog } from "@/components/editor/shortcuts-dialog"
import { StarterTemplatesModal } from "@/components/editor/starter-templates-modal"
import { WorkspaceActionsIsland } from "@/components/editor/workspace-actions-island"
import { WorkspaceCommandPalette } from "@/components/editor/workspace-command-palette"
import {
  WorkspaceCommandsContext,
  type WorkspaceCommands,
} from "@/components/editor/workspace-commands"
import { WorkspaceTitleIsland } from "@/components/editor/workspace-title-island"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useCommandPaletteShortcut } from "@/components/shell/command-palette"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"
import { useLocalizeTemplate } from "@/hooks/use-localize-template"
import { usePendingStart } from "@/hooks/use-pending-start"
import { PlayModeContext, usePlayMode } from "@/hooks/use-play-mode"
import { useProjectActions } from "@/hooks/use-project-actions"
import { useShareDialog } from "@/hooks/use-share-dialog"
import { downloadDataUrl, exportFileName, type CanvasExportOptions } from "@/lib/canvas-export"
import type { CanvasFlow } from "@/lib/canvas-flows"
import { playableFlows } from "@/lib/lessons"
import { templateOf } from "@/lib/starter-templates"
import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"
import type { ProjectSummary } from "@/types/project"

/** What the animated export offers when it opens (specs 47, 47c). */
interface AnimationExport {
  flows: CanvasFlow[]
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  /** The story, lesson or path picked first (`exportIdOfFlow`, `lesson:<key>`). */
  initialSourceId: string | null
}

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
 * and the AI button; the AI sidebar floats on the right. Also owns the
 * delight pass (spec 43): command palette (Ctrl/Cmd+K), shortcuts sheet,
 * export, toasts and first-run coach marks.
 */
export function WorkspaceShell(props: WorkspaceShellProps) {
  // Low-level designs (spec 53) are shared by the canvas, the panels, the
  // AI sidebar and the palette.
  return (
    <ProjectDesignsProvider projectId={props.project.id}>
      <WorkspaceShellContent {...props} />
    </ProjectDesignsProvider>
  )
}

function WorkspaceShellContent({ project, isOwner }: WorkspaceShellProps) {
  const t = useTranslations("editor.toasts")
  const [isAiOpen, setIsAiOpen] = useState(false)
  const aiToggleRef = useRef<HTMLButtonElement>(null)
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false)
  const [isPaletteOpen, setIsPaletteOpen] = useState(false)
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [animationExport, setAnimationExport] = useState<AnimationExport | null>(null)
  const [isAnimationOpen, setIsAnimationOpen] = useState(false)
  const play = usePlayMode()
  const playButtonRef = useRef<HTMLButtonElement>(null)
  const [isPlayMenuOpen, setIsPlayMenuOpen] = useState(false)
  const [aiRequest, setAiRequest] = useState<AiSidebarRequest | null>(null)
  const canvasRef = useRef<CollaborativeCanvasHandle>(null)
  const share = useShareDialog(project.id, isOwner)
  const projectActions = useProjectActions()
  // Null until the room and the saved canvas have loaded.
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null)
  // A project created from the home may ask for a first step: a starter
  // template (imported once the canvas has loaded) or a prompt for the AI
  // (sent by the AI sidebar once the room is connected; the sidebar opens).
  const { pending, clear: clearPending } = usePendingStart(project.id)
  const pendingPrompt = pending?.kind === "prompt" ? pending.prompt : null
  const pendingChoice = pending?.kind === "prompt" ? (pending.choice ?? null) : null
  const isCanvasReady = saveStatus !== null
  const localizeTemplate = useLocalizeTemplate()
  const { requireConnection } = useAiConnection()

  useCommandPaletteShortcut(isPaletteOpen, setIsPaletteOpen)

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

  const openAi = useCallback(() => setIsAiOpen(true), [])

  const closeAi = useCallback(() => {
    // Move focus out first: the sidebar becomes inert once closed.
    aiToggleRef.current?.focus()
    setIsAiOpen(false)
  }, [])

  // Play mode (specs 47 and 47a): a request path or the lesson, on a copy
  // of the canvas as rendered now.
  const {
    start: startPathOn,
    startLesson: startLessonOn,
    exit: exitPlayMode,
    session: playSession,
    availability,
  } = play
  // Designed flows (spec 53) play too, before the request paths.
  const designFlows = useProjectDesigns()?.flows ?? null
  const startPath = useCallback(() => {
    if (playSession) return
    const canvas = canvasRef.current?.getRenderedCanvas()
    if (canvas) startPathOn(canvas, designFlows ?? [])
  }, [playSession, startPathOn, designFlows])
  const hasDesignedFlow = useMemo(
    () => (designFlows ?? []).some((flow) => flow.steps.some((step) => step.edgeId !== null)),
    [designFlows],
  )

  const startLesson = useCallback(() => {
    if (playSession) return
    const canvas = canvasRef.current?.getRenderedCanvas()
    if (canvas) startLessonOn(canvas)
  }, [playSession, startLessonOn])

  const canPath = isCanvasReady && (availability.flows || hasDesignedFlow) && playSession === null
  const canLesson = isCanvasReady && availability.lessons && playSession === null

  const openPlayMenu = useCallback(() => {
    if (canPath || canLesson) setIsPlayMenuOpen(true)
  }, [canPath, canLesson])

  const exitPlay = useCallback(() => {
    exitPlayMode()
    // The button is back once the caption card has gone.
    requestAnimationFrame(() => playButtonRef.current?.focus())
  }, [exitPlayMode])

  /** Opens the animated export, on play's copy while playing. */
  const openAnimationExport = useCallback(
    (sourceId: string | null = null) => {
      if (playSession) {
        const flows =
          playSession.kind === "path"
            ? playSession.flows
            : playableFlows(playSession.nodes, playSession.edges)
        setAnimationExport({ flows, nodes: playSession.nodes, edges: playSession.edges, initialSourceId: sourceId })
      } else {
        const canvas = canvasRef.current?.getRenderedCanvas()
        setAnimationExport({
          flows: canvas ? playableFlows(canvas.nodes, canvas.edges) : [],
          nodes: canvas?.nodes ?? [],
          edges: canvas?.edges ?? [],
          initialSourceId: sourceId,
        })
      }
      setIsAnimationOpen(true)
    },
    [playSession],
  )

  const commands = useMemo<WorkspaceCommands>(
    () => ({
      openAi,
      toggleAi: () => (isAiOpen ? closeAi() : setIsAiOpen(true)),
      openTemplates: () => setIsTemplatesOpen(true),
      openShortcuts: () => setIsShortcutsOpen(true),
      openPlayMenu,
      startLesson,
    }),
    [openAi, closeAi, isAiOpen, openPlayMenu, startLesson],
  )

  const isPlaying = playSession !== null

  /** "Designs ready — Open" after a run of several (spec 53): the Docs tab. */
  const openDocs = useCallback(() => {
    setIsAiOpen(true)
    setAiRequest((previous) => ({ kind: "docs", id: (previous?.id ?? 0) + 1 }))
  }, [])

  /** Without an AI connection, the settings dialog opens first (spec 45). */
  function requestAi(
    request: { kind: "ask"; text: string } | { kind: "spec" } | { kind: "buildPack" },
  ) {
    setIsAiOpen(true)
    requireConnection(() =>
      setAiRequest((previous) => ({ ...request, id: (previous?.id ?? 0) + 1 })),
    )
  }

  async function exportImage(options: CanvasExportOptions): Promise<ExportFailure | null> {
    const canvas = canvasRef.current
    if (!canvas || !isCanvasReady) return "failed"
    try {
      const dataUrl = await canvas.exportImage(options)
      if (!dataUrl) return "empty"
      downloadDataUrl(dataUrl, exportFileName(project.name, options.format))
      return null
    } catch {
      return "failed"
    }
  }

  return (
    // `overflow-clip`, not `overflow-hidden`: clipped but not a scroll
    // container, so nothing (focus, scrollIntoView) can shift the chrome and
    // canvas sideways toward the off-screen panels.
    <WorkspaceCommandsContext value={commands}>
      <PlayModeContext value={play}>
      <div className={cn("relative h-dvh overflow-clip bg-page", excalifont.variable)}>
        <CanvasRoom
          roomId={project.id}
          canvasRef={canvasRef}
          onSaveStatusChange={setSaveStatus}
          canvasOverlay={<PlayMode onExit={exitPlay} onExport={openAnimationExport} />}
        >
          <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex items-start justify-between gap-3">
            <WorkspaceTitleIsland
              project={project}
              isOwner={isOwner}
              saveStatus={saveStatus}
              onSaveNow={() => canvasRef.current?.saveNow()}
              onOpenTemplates={() => setIsTemplatesOpen(true)}
              onOpenPalette={() => setIsPaletteOpen(true)}
              onExport={() => setIsExportOpen(true)}
              onPlay={startPath}
              canPlay={canPath}
              onLesson={startLesson}
              canLesson={canLesson}
              onExportAnimation={() => openAnimationExport()}
              className={SIDE_ISLAND}
            />
            <WorkspaceActionsIsland
              play={{
                isPlaying,
                unavailable: !isCanvasReady
                  ? "loading"
                  : availability.flows || hasDesignedFlow || availability.lessons
                    ? null
                    : "noContent",
                canLesson,
                canPath,
                menuOpen: isPlayMenuOpen,
                onMenuOpenChange: setIsPlayMenuOpen,
                onLesson: startLesson,
                onPath: startPath,
                onExit: exitPlay,
              }}
              playButtonRef={playButtonRef}
              onShare={share.open}
              isAiOpen={isAiOpen}
              onToggleAi={commands.toggleAi}
              aiToggleRef={aiToggleRef}
              className={`shrink-0 ${SIDE_ISLAND}`}
            />
          </div>
          <AiSidebar
            projectId={project.id}
            projectName={project.name}
            getCanvasSnapshot={getCanvasSnapshot}
            // Side panels slide away while playing (spec 47).
            isOpen={(isAiOpen || pendingPrompt !== null) && !isPlaying}
            onOpen={openAi}
            onClose={closeAi}
            request={aiRequest}
            pendingPrompt={pendingPrompt}
            pendingChoice={pendingChoice}
            onTakePendingPrompt={takePendingPrompt}
          />
          {/* Over the AI sidebar's place; hidden while playing (spec 53). */}
          <DesignView hidden={isPlaying} />
        </CanvasRoom>
        <DesignRunDialog />
        <DesignReadyToast onOpenDocs={openDocs} />
        <CoachMarks enabled={isCanvasReady} />
        <ShareDialog projectName={project.name} share={share} />
        <StarterTemplatesModal
          open={isTemplatesOpen}
          onOpenChange={setIsTemplatesOpen}
          onImport={(template, mode) => {
            // Empty until the room has loaded the canvas.
            const canvas = canvasRef.current
            if (!canvas || !isCanvasReady) return false
            canvas.importTemplate(template, localizeTemplate(template), mode)
            toast(t("templateAdded"), {
              action: { label: t("undo"), onClick: () => canvasRef.current?.undo() },
            })
            return true
          }}
        />
        <ShortcutsDialog open={isShortcutsOpen} onOpenChange={setIsShortcutsOpen} />
        <ExportImageDialog
          open={isExportOpen}
          onOpenChange={setIsExportOpen}
          onExport={exportImage}
        />
        <WorkspaceCommandPalette
          open={isPaletteOpen}
          onOpenChange={setIsPaletteOpen}
          projectId={project.id}
          onNewProject={() => projectActions.openCreate()}
          onShare={share.open}
          onGenerateSpec={() => requestAi({ kind: "spec" })}
          onGenerateBuildPack={() => requestAi({ kind: "buildPack" })}
          onOpenAi={openAi}
          onOpenTemplates={() => setIsTemplatesOpen(true)}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          onExport={() => setIsExportOpen(true)}
          onPlay={startPath}
          canPlay={canPath}
          onLesson={startLesson}
          canLesson={canLesson}
          onExportAnimation={() => openAnimationExport()}
          onPlaceComponent={(placement) => canvasRef.current?.placeComponent(placement)}
          onPlaceZone={() => canvasRef.current?.placeZone()}
          onPlaceNote={() => canvasRef.current?.placeNote()}
          onAsk={(text) => requestAi({ kind: "ask", text })}
        />
        <ExportAnimationDialog
          open={isAnimationOpen}
          onOpenChange={setIsAnimationOpen}
          projectName={project.name}
          flows={animationExport?.flows ?? []}
          nodes={animationExport?.nodes ?? []}
          edges={animationExport?.edges ?? []}
          initialSourceId={animationExport?.initialSourceId}
          capture={() => canvasRef.current?.captureFlowSource() ?? null}
        />
        <ProjectDialogs actions={projectActions} />
      </div>
      </PlayModeContext>
    </WorkspaceCommandsContext>
  )
}
