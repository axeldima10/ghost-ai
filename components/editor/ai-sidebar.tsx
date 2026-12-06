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

import { X } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiActivity } from "@/components/editor/ai-activity"
import { AiArchitectPanel } from "@/components/editor/ai-architect-panel"
import { AiSpecsPanel } from "@/components/editor/ai-specs-panel"
import { GhostMark } from "@/components/shell/ghost-mark"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import { cn } from "@/lib/utils"
import type { CanvasSnapshot } from "@/types/canvas"

interface AiSidebarProps {
  /** The open project; the Specs tab lists its specs. */
  projectId: string
  /** Current canvas contents for spec generation (null while loading). */
  getCanvasSnapshot: () => CanvasSnapshot | null
  isOpen: boolean
  onClose: () => void
  /** A prompt from the projects home to send once the room is ready. */
  pendingPrompt?: string | null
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
  getCanvasSnapshot,
  isOpen,
  onClose,
  pendingPrompt = null,
  onTakePendingPrompt,
}: AiSidebarProps) {
  const t = useTranslations("ai.sidebar")
  const tCommon = useTranslations("common")
  const { isGenerating } = useAiActivity()
  // Here, not in the panel: the tab panel unmounts when Specs is open, and a
  // run must keep being followed until its final message is posted.
  const designRun = useDesignRun()
  const specRun = useSpecRun(getCanvasSnapshot)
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

  useEffect(() => {
    if (!pendingPrompt || !canStart || sentPendingPrompt.current) return
    sentPendingPrompt.current = true
    onTakePendingPrompt?.()
    start(pendingPrompt).catch(() => setUnsentPrompt(pendingPrompt))
  }, [pendingPrompt, canStart, start, onTakePendingPrompt])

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
          onClick={onClose}
          aria-label={t("close")}
          className="rounded-xl"
        >
          <X className="size-5" />
        </Button>
      </header>

      <Tabs defaultValue="architect" className="min-h-0 flex-1 gap-0">
        <div className="px-3">
          <TabsList className="h-9 w-full rounded-xl border border-surface-border bg-subtle/60 p-0.5">
            <TabsTrigger value="architect" className={tabTriggerClass}>
              {t("architectTab")}
            </TabsTrigger>
            <TabsTrigger value="specs" className={tabTriggerClass}>
              {t("specsTab")}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="architect" className="flex min-h-0 flex-col">
          <AiArchitectPanel designRun={designRun} draftSeed={unsentPrompt} />
        </TabsContent>
        <TabsContent value="specs" className="flex min-h-0 flex-col">
          <AiSpecsPanel projectId={projectId} specRun={specRun} />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
