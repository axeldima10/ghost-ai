"use client"

import { useEffect, useState } from "react"

import { useAiActivity } from "@/components/editor/ai-activity"
import { AiStatusIcon } from "@/components/editor/ai-status-icon"
import { cn } from "@/lib/utils"
import { isFinishedStatus, statusText } from "@/types/tasks"

/** How long a finished run's last message stays on screen (ms). */
const FINISHED_VISIBLE_MS = 8000

/**
 * The latest AI status, shown to everyone in the room as a pill at the top of
 * the canvas. Reads the shared AI activity (`AiActivityProvider`); renders an
 * empty live region until there is a status.
 */
export function AiStatusFeed() {
  const { latest } = useAiActivity()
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
      className="pointer-events-none absolute top-4 left-1/2 z-20 flex max-w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 justify-center"
    >
      {visible && (
        <p
          className={cn(
            "flex items-center gap-2 rounded-full border bg-surface/90 px-3 py-1.5 text-xs text-copy-primary shadow-lg backdrop-blur",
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
