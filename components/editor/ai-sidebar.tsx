"use client"

import { Bot, X } from "lucide-react"

import { useAiActivity } from "@/components/editor/ai-activity"
import { AiArchitectPanel } from "@/components/editor/ai-architect-panel"
import { AiSpecsPanel } from "@/components/editor/ai-specs-panel"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDesignRun } from "@/hooks/use-design-run"
import { useSpecRun } from "@/hooks/use-spec-run"
import { cn } from "@/lib/utils"
import type { CanvasSnapshot } from "@/types/canvas"

interface AiSidebarProps {
  /** The open project; the Specs tab lists its specs. */
  projectId: string
  /** Current canvas contents for spec generation (null while loading). */
  getCanvasSnapshot: () => CanvasSnapshot | null
  isOpen: boolean
  onClose: () => void
}

const tabTriggerClass =
  "text-copy-muted hover:text-copy-primary data-active:bg-ai/15 data-active:text-ai-text dark:text-copy-muted dark:hover:text-copy-primary dark:data-active:border-transparent dark:data-active:bg-ai/15 dark:data-active:text-ai-text"

/** Right-hand floating slide-over: AI chat and generated specs. */
export function AiSidebar({
  projectId,
  getCanvasSnapshot,
  isOpen,
  onClose,
}: AiSidebarProps) {
  const { isGenerating } = useAiActivity()
  // Here, not in the panel: the tab panel unmounts when Specs is open, and a
  // run must keep being followed until its final message is posted.
  const designRun = useDesignRun()
  const specRun = useSpecRun(getCanvasSnapshot)

  return (
    <aside
      id="ai-sidebar"
      aria-label="AI workspace"
      inert={!isOpen}
      className={cn(
        "fixed top-16 right-2 bottom-2 z-40 flex w-80 max-w-[calc(100vw-1rem)] flex-col rounded-2xl border border-surface-border bg-surface/95 shadow-2xl backdrop-blur-md transition-[translate,visibility] duration-200 ease-out",
        // Closed: slide fully off-screen (the extra 0.5rem covers the right offset),
        // then hide once the slide ends so no shadow or border can remain visible.
        isOpen ? "visible translate-x-0" : "invisible translate-x-[calc(100%+0.5rem)]"
      )}
    >
      <header className="flex items-center gap-3 border-b border-surface-border py-3 pr-2 pl-4">
        <span className="relative flex size-8 shrink-0 items-center justify-center rounded-xl bg-ai/15 text-ai-text">
          <Bot className="size-4" />
          {isGenerating && (
            // Small "working" dot on the bot icon, the same for everyone in
            // the room; the panel's status line says what is happening.
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full border-2 border-surface bg-ai"
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-medium text-copy-primary">
            AI Workspace
          </h2>
          <p
            className={cn(
              "truncate text-xs",
              isGenerating ? "text-ai-text" : "text-copy-muted",
            )}
          >
            {isGenerating ? "Ghost AI is working…" : "Collaborate with Ghost AI"}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close AI sidebar"
        >
          <X className="size-5" />
        </Button>
      </header>

      <Tabs defaultValue="architect" className="min-h-0 flex-1 gap-0">
        <div className="px-3 pt-3">
          <TabsList className="w-full bg-elevated">
            <TabsTrigger value="architect" className={tabTriggerClass}>
              AI Architect
            </TabsTrigger>
            <TabsTrigger value="specs" className={tabTriggerClass}>
              Specs
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="architect" className="flex min-h-0 flex-col">
          <AiArchitectPanel designRun={designRun} />
        </TabsContent>
        <TabsContent value="specs" className="flex min-h-0 flex-col">
          <AiSpecsPanel projectId={projectId} specRun={specRun} />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
