import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react"

import { cn } from "@/lib/utils"
import type { AiStatusKind } from "@/types/tasks"

/** Spinner while a run is going, check when done, alert on failure. */
export function AiStatusIcon({
  kind,
  className,
}: {
  kind: AiStatusKind
  className?: string
}) {
  if (kind === "complete") {
    return (
      <CircleCheck
        aria-hidden
        className={cn("size-4 shrink-0 text-success", className)}
      />
    )
  }
  if (kind === "error") {
    return (
      <CircleAlert
        aria-hidden
        className={cn("size-4 shrink-0 text-error", className)}
      />
    )
  }
  return (
    <LoaderCircle
      aria-hidden
      className={cn("size-4 shrink-0 animate-spin text-ai-text", className)}
    />
  )
}
