"use client"

import { Sparkles, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface AiSidebarProps {
  isOpen: boolean
  onClose: () => void
}

/** Right-hand slide-over reserved for the AI chat; a placeholder for now. */
export function AiSidebar({ isOpen, onClose }: AiSidebarProps) {
  return (
    <aside
      id="ai-sidebar"
      aria-label="AI assistant"
      inert={!isOpen}
      className={cn(
        "fixed top-16 right-2 bottom-2 z-40 flex w-80 max-w-[calc(100vw-1rem)] flex-col rounded-2xl border border-surface-border bg-surface/95 shadow-2xl backdrop-blur-md transition-[translate,visibility] duration-200 ease-out",
        // Closed: slide fully off-screen (the extra 0.5rem covers the right offset),
        // then hide once the slide ends so no shadow or border can remain visible.
        isOpen ? "visible translate-x-0" : "invisible translate-x-[calc(100%+0.5rem)]"
      )}
    >
      <div className="flex items-center justify-between border-b border-surface-border py-2 pr-2 pl-4">
        <h2 className="flex items-center gap-2 text-sm font-medium text-copy-primary">
          <Sparkles className="size-4 text-ai-text" />
          AI Assistant
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close AI sidebar"
        >
          <X className="size-5" />
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-copy-muted">
        <Sparkles className="size-8" />
        <p>AI chat is coming soon.</p>
      </div>
    </aside>
  )
}
