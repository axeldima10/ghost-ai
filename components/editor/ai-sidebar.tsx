"use client"

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react"

import { Settings, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { useAiActivity } from "@/components/editor/ai-activity"
import { AiArchitectPanel } from "@/components/editor/ai-architect-panel"
import { AiDocsPanel } from "@/components/editor/ai-docs-panel"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { GhostMark } from "@/components/shell/ghost-mark"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBuildPackPrefill } from "@/hooks/use-build-pack-prefill"
import { useBuildPackRun } from "@/hooks/use-build-pack-run"
import { useDesignRun } from "@/hooks/use-design-run"
import { useSpecRun } from "@/hooks/use-spec-run"
import {
  AI_SIDEBAR_MAX_WIDTH,
  AI_SIDEBAR_MIN_WIDTH,
  getAiSidebarWidth,
  getServerAiSidebarWidth,
  setAiSidebarWidth,
  subscribeAiSidebarWidth,
} from "@/lib/ai-sidebar-width"
import type { AiRunChoice } from "@/lib/ai-providers"
import { cn } from "@/lib/utils"
import type { CanvasSnapshot } from "@/types/canvas"

/**
 * Something the workspace asks the sidebar to do (spec 43, command palette):
 * send a prompt to Ghost AI, generate a spec, or open the build pack
 * questionnaire (spec 46). A new `id` is a new request.
 */
export type AiSidebarRequest =
  | { id: number; kind: "ask"; text: string }
  | { id: number; kind: "spec" }
  | { id: number; kind: "buildPack" }
  /** Shows the Docs tab ("Designs ready — Open" after a run of several, spec 53). */
  | { id: number; kind: "docs" }

type AiTab = "architect" | "docs"

function isAiTab(value: unknown): value is AiTab {
  return value === "architect" || value === "docs"
}

interface AiSidebarProps {
  /** The open project; the Docs tab lists its specs and build packs. */
  projectId: string
  /** Its name, to prefill the build pack questionnaire. */
  projectName: string
  /** Current canvas contents for spec generation (null while loading). */
  getCanvasSnapshot: () => CanvasSnapshot | null
  isOpen: boolean
  /** Opens the sidebar (the "Spec ready — Open" toast). */
  onOpen: () => void
  onClose: () => void
  /** The latest request from the workspace, handled once per `id`. */
  request?: AiSidebarRequest | null
  /** A prompt from the projects home to send once the room is ready. */
  pendingPrompt?: string | null
  /** The model and effort picked with the pending prompt on the home (spec 45a). */
  pendingChoice?: AiRunChoice | null
  /** Called when the pending prompt is being sent (clears it, opens the sidebar). */
  onTakePendingPrompt?: () => void
}

/** Keyboard resize step (px). */
const RESIZE_STEP = 16

// Segmented control: neutral track, the active tab raised on the surface.
const tabTriggerClass =
  "rounded-lg text-copy-muted hover:text-copy-primary data-active:bg-elevated data-active:text-copy-primary data-active:shadow-card dark:text-copy-muted dark:hover:text-copy-primary dark:data-active:border-transparent dark:data-active:bg-elevated dark:data-active:text-copy-primary"

/**
 * Floating panel on strong glass (dense text) on the right, below the
 * top-right island: Ghost AI
 * chat and generated specs. Its width is resizable from the left edge
 * (320–520px, remembered locally); below `md` it spans the screen width.
 */
export function AiSidebar({
  projectId,
  projectName,
  getCanvasSnapshot,
  isOpen,
  onOpen,
  onClose,
  request = null,
  pendingPrompt = null,
  pendingChoice = null,
  onTakePendingPrompt,
}: AiSidebarProps) {
  const t = useTranslations("ai.sidebar")
  const tToasts = useTranslations("ai.toasts")
  const tCommon = useTranslations("common")
  const { isGenerating } = useAiActivity()
  const { isDisconnected, openSettings } = useAiConnection()
  // Here, not in the panel: the tab panel unmounts when Specs is open, and a
  // run must keep being followed until its final message is posted.
  const designRun = useDesignRun()
  const specRun = useSpecRun(getCanvasSnapshot)
  const buildPackRun = useBuildPackRun(getCanvasSnapshot)
  const loadBuildPackAnswers = useBuildPackPrefill(projectId, projectName, getCanvasSnapshot)
  const [isQuestionnaireOpen, setIsQuestionnaireOpen] = useState(false)
  // A pending prompt that could not be posted goes back in the input.
  const [unsentPrompt, setUnsentPrompt] = useState<string | null>(null)
  const sentPendingPrompt = useRef(false)
  const { canStart, start } = designRun
  const width = useSyncExternalStore(
    subscribeAiSidebarWidth,
    getAiSidebarWidth,
    getServerAiSidebarWidth,
  )
  const [isResizing, setIsResizing] = useState(false)
  const [tab, setTab] = useState<AiTab>("architect")
  // A spec or pack to open in the Docs tab once listed ("… ready — Open").
  const [previewSpecId, setPreviewSpecId] = useState<string | null>(null)
  const [previewPackId, setPreviewPackId] = useState<string | null>(null)
  // A spec or pack finished while the Docs tab was not in view: its badge pulses once.
  const [hasNewSpec, setHasNewSpec] = useState(false)
  const [hasNewBuildPack, setHasNewBuildPack] = useState(false)
  const isSpecsInView = isOpen && tab === "docs"
  if (hasNewSpec && isSpecsInView) setHasNewSpec(false)
  if (hasNewBuildPack && isSpecsInView) setHasNewBuildPack(false)

  // Requests from the command palette: ask Ghost AI, or generate a spec.
  // The tab switches right away; sending happens in the effect below. A
  // prompt that cannot be sent now (a run is active) waits in the input.
  const [seenRequestId, setSeenRequestId] = useState<number | null>(null)
  const [sendRequest, setSendRequest] = useState<AiSidebarRequest | null>(null)
  if (request && request.id !== seenRequestId) {
    setSeenRequestId(request.id)
    setTab(request.kind === "ask" ? "architect" : "docs")
    if (request.kind === "buildPack") setIsQuestionnaireOpen(true)
    else if (request.kind === "docs") {
      // Only the tab changes.
    } else if (request.kind === "ask" && (!canStart || isGenerating)) setUnsentPrompt(request.text)
    else setSendRequest(request)
  }
  const sentRequest = useRef<number | null>(null)
  useEffect(() => {
    if (!sendRequest || sentRequest.current === sendRequest.id) return
    sentRequest.current = sendRequest.id
    if (sendRequest.kind === "spec") {
      if (!specRun.isRunning) void specRun.start()
    } else if (sendRequest.kind === "ask") {
      start(sendRequest.text).catch(() => setUnsentPrompt(sendRequest.text))
    }
  }, [sendRequest, start, specRun])

  // "Spec ready — Open" once per finished spec; the Docs tab badge pulses
  // when the spec is not in view.
  const { readySpecId } = specRun
  const [seenReadySpecId, setSeenReadySpecId] = useState<string | null>(null)
  if (readySpecId && readySpecId !== seenReadySpecId) {
    setSeenReadySpecId(readySpecId)
    if (!isSpecsInView) setHasNewSpec(true)
  }
  const announcedSpec = useRef<string | null>(null)
  useEffect(() => {
    if (!readySpecId || announcedSpec.current === readySpecId) return
    announcedSpec.current = readySpecId
    toast(tToasts("specReady"), {
      action: {
        label: tToasts("openSpec"),
        onClick: () => {
          onOpen()
          setTab("docs")
          setPreviewSpecId(readySpecId)
        },
      },
    })
  }, [readySpecId, onOpen, tToasts])

  // "Build pack ready — Open", like specs (spec 46).
  const { readyPackId } = buildPackRun
  const [seenReadyPackId, setSeenReadyPackId] = useState<string | null>(null)
  if (readyPackId && readyPackId !== seenReadyPackId) {
    setSeenReadyPackId(readyPackId)
    if (!isSpecsInView) setHasNewBuildPack(true)
  }
  const announcedPack = useRef<string | null>(null)
  useEffect(() => {
    if (!readyPackId || announcedPack.current === readyPackId) return
    announcedPack.current = readyPackId
    toast(tToasts("buildPackReady"), {
      action: {
        label: tToasts("openBuildPack"),
        onClick: () => {
          onOpen()
          setTab("docs")
          setPreviewPackId(readyPackId)
        },
      },
    })
  }, [readyPackId, onOpen, tToasts])

  useEffect(() => {
    // Without an AI connection (removed since the home checked it), the
    // prompt waits, the sidebar stays open on "Connect your AI", and it is
    // sent once the user connects (spec 45).
    if (!pendingPrompt || !canStart || isDisconnected || sentPendingPrompt.current) return
    sentPendingPrompt.current = true
    onTakePendingPrompt?.()
    start(pendingPrompt, pendingChoice).catch(() => setUnsentPrompt(pendingPrompt))
  }, [pendingPrompt, pendingChoice, canStart, start, onTakePendingPrompt, isDisconnected])

  function handleResizeStart(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    setIsResizing(true)

    function move(moveEvent: globalThis.PointerEvent) {
      // The panel is anchored on the right: dragging left widens it.
      setAiSidebarWidth(startWidth + startX - moveEvent.clientX, false)
    }
    function end() {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
      setAiSidebarWidth(getAiSidebarWidth())
      setIsResizing(false)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
  }

  function handleResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    const next =
      event.key === "ArrowLeft"
        ? width + RESIZE_STEP
        : event.key === "ArrowRight"
          ? width - RESIZE_STEP
          : event.key === "Home"
            ? AI_SIDEBAR_MIN_WIDTH
            : event.key === "End"
              ? AI_SIDEBAR_MAX_WIDTH
              : null
    if (next === null) return
    event.preventDefault()
    setAiSidebarWidth(next)
  }

  return (
    <aside
      id="ai-sidebar"
      aria-label={t("label")}
      inert={!isOpen}
      style={{ "--ai-sidebar-width": `${width}px` } as CSSProperties}
      className={cn(
        "glass-strong absolute top-[4.5rem] right-3 bottom-3 z-40 flex flex-col rounded-2xl max-md:bottom-16 max-md:left-3 md:w-(--ai-sidebar-width)",
        !isResizing &&
          "transition-[translate,opacity,visibility] duration-(--duration-slow) ease-out-expo",
        // Closed: slide off to the right and fade, then hide once the slide
        // ends so no shadow or border can remain visible.
        isOpen
          ? "visible translate-x-0 opacity-100"
          : "invisible translate-x-[calc(100%+0.75rem)] opacity-0",
      )}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("resize")}
        aria-valuemin={AI_SIDEBAR_MIN_WIDTH}
        aria-valuemax={AI_SIDEBAR_MAX_WIDTH}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={handleResizeStart}
        onKeyDown={handleResizeKey}
        className="group absolute inset-y-4 -left-1.5 z-10 flex w-3 cursor-ew-resize touch-none justify-center outline-none max-md:hidden"
      >
        <span
          aria-hidden
          className={cn(
            "h-full w-0.5 rounded-full bg-transparent transition-colors duration-(--duration-fast) group-hover:bg-brand/50 group-focus-visible:bg-brand",
            isResizing && "bg-brand",
          )}
        />
      </div>

      <header className="flex items-center gap-3 py-3 pr-2 pl-4">
        <span
          className={cn(
            "rounded-xl transition-shadow duration-(--duration-slow)",
            isGenerating && "ai-glow",
          )}
        >
          <GhostMark />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold tracking-tight text-copy-primary">
            {tCommon("appName")}
          </h2>
          <p
            className={cn(
              "truncate text-xs",
              isGenerating ? "text-ai-text" : "text-copy-muted",
            )}
          >
            {isGenerating ? t("working") : t("idle")}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={openSettings}
          aria-label={t("aiSettings")}
          title={t("aiSettings")}
          className="rounded-xl"
        >
          <Settings className="size-4.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("close")}
          className="rounded-xl"
        >
          <X className="size-5" />
        </Button>
      </header>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (isAiTab(value)) setTab(value)
        }}
        className="min-h-0 flex-1 gap-0"
      >
        <div className="px-3">
          <TabsList className="h-9 w-full rounded-xl border border-surface-border bg-subtle/60 p-0.5">
            <TabsTrigger value="architect" className={tabTriggerClass}>
              {t("architectTab")}
            </TabsTrigger>
            <TabsTrigger value="docs" className={tabTriggerClass}>
              {t("specsTab")}
              {(hasNewSpec || hasNewBuildPack) && (
                <>
                  <span aria-hidden className="badge-pulse size-1.5 rounded-full bg-brand" />
                  <span className="sr-only">{hasNewSpec ? t("newSpec") : t("newBuildPack")}</span>
                </>
              )}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="architect" className="flex min-h-0 flex-col">
          <AiArchitectPanel designRun={designRun} draftSeed={unsentPrompt} />
        </TabsContent>
        <TabsContent value="docs" className="flex min-h-0 flex-col">
          <AiDocsPanel
            projectId={projectId}
            specRun={specRun}
            buildPackRun={buildPackRun}
            loadBuildPackAnswers={loadBuildPackAnswers}
            isQuestionnaireOpen={isQuestionnaireOpen}
            onQuestionnaireOpenChange={setIsQuestionnaireOpen}
            previewSpecId={previewSpecId}
            previewPackId={previewPackId}
          />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
