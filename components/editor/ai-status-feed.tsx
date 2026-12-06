"use client"

import { useEffect, useState } from "react"

import { useAiActivity } from "@/components/editor/ai-activity"
import { AiStatusIcon } from "@/components/editor/ai-status-icon"
import { useAiStatusText } from "@/hooks/use-ai-status-text"
import { cn } from "@/lib/utils"
import { isFinishedStatus } from "@/types/tasks"

/** How long a finished run's last message stays on screen (ms). */
const FINISHED_VISIBLE_MS = 8000

/**
 * The latest AI status, shown to everyone in the room as a pill at the top of
 * the canvas, below the tool bar. Reads the shared AI activity (`AiActivityProvider`); renders an
 * empty live region until there is a status. Each person reads it in their
 * own language (the feed stores message codes, not sentences).
 */
export function AiStatusFeed() {
  const { latest } = useAiActivity()
  const statusText = useAiStatusText()
  // The last message of a finished run fades out after a while; messages of
  // a run in progress stay until the next one replaces them.
  const [expiredId, setExpiredId] = useState<string | null>(null)

  useEffect(() => {
    if (!latest || !isFinishedStatus(latest.status)) return
    const remaining = latest.createdAt + FINISHED_VISIBLE_MS - Date.now()
    const timer = setTimeout(
      () => setExpiredId(latest.id),
      Math.max(0, remaining),
    )
    return () => clearTimeout(timer)
  }, [latest])

  const visible = latest && latest.id !== expiredId ? latest.status : null

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute top-[4.5rem] left-1/2 z-20 flex max-w-[min(32rem,calc(100%-1.5rem))] -translate-x-1/2 justify-center"
    >
      {visible && (
        <p
          className={cn(
            "glass flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-copy-primary",
            visible.kind === "error" ? "border-error/40" : "border-ai/40",
          )}
        >
          <AiStatusIcon kind={visible.kind} />
          <span className="line-clamp-2">{statusText(visible)}</span>
        </p>
      )}
    </div>
  )
}
