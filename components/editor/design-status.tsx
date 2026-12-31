"use client"

import { FileText, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

import type { ComponentDesignStatus, DesignState } from "@/components/editor/project-designs"
import type { DesignChange } from "@/lib/lld/basis"
import { isComponentKind } from "@/lib/node-details"
import { technologyName } from "@/lib/technologies"
import { cn } from "@/lib/utils"

// Shared pieces of the low-level design UI (spec 53): a design's status as
// words, why it is out of date, and the status dot.

/** "Technology changed: PostgreSQL → MySQL", "Connections changed (1 added)". */
export function useDesignChangeText(): (change: DesignChange) => string {
  const t = useTranslations("designs.changes")
  const tKinds = useTranslations("canvas.components.kinds")
  const none = t("none")
  const kindName = (kind: string) => (kind ? (isComponentKind(kind) ? tKinds(kind) : kind) : none)
  return (change) => {
    switch (change.code) {
      case "labelChanged":
        return t("labelChanged", { from: change.from || none, to: change.to || none })
      case "kindChanged":
        return t("kindChanged", { from: kindName(change.from), to: kindName(change.to) })
      case "techChanged":
        return t("techChanged", {
          from: change.from ? technologyName(change.from) : none,
          to: change.to ? technologyName(change.to) : none,
        })
      case "descriptionChanged":
        return t("descriptionChanged")
      case "connectionsChanged":
        return t("connectionsChanged", { added: change.added, removed: change.removed, changed: change.changed })
    }
  }
}

const DOT_CLASS: Record<DesignState, string> = {
  none: "bg-copy-faint/60",
  fresh: "bg-success",
  stale: "bg-warning",
  designing: "bg-ai-text animate-pulse",
}

/** The status in a few words, with its dot; `changes` lists why it is out of date. */
export function DesignStatusLine({
  status,
  showChanges = false,
  className,
}: {
  status: ComponentDesignStatus
  showChanges?: boolean
  className?: string
}) {
  const t = useTranslations("designs.status")
  const changeText = useDesignChangeText()
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-copy-secondary">
        {status.state === "designing" ? (
          <Loader2 aria-hidden className="size-3 shrink-0 animate-spin text-ai-text" />
        ) : (
          <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASS[status.state])} />
        )}
        <span className={cn("truncate", status.state === "designing" && "text-ai-text")}>{t(status.state)}</span>
      </span>
      {showChanges && status.state === "stale" && status.changes.length > 0 ? (
        <ul className="flex flex-col gap-0.5 pl-3 text-[11px] text-copy-muted">
          {status.changes.map((change, index) => (
            <li key={index} className="list-disc">
              {changeText(change)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * The canvas badge (spec 53): a small document at a designed component's
 * top-right corner, an amber dot when out of date. Opens the design view.
 * Kept out of image and video exports (`data-export-ignore`).
 */
export function DesignBadge({
  status,
  name,
  offset,
  onOpen,
}: {
  status: ComponentDesignStatus
  name: string
  /** Moves it left of the lock badge. */
  offset: boolean
  onOpen: () => void
}) {
  const t = useTranslations("designs.badge")
  const label =
    status.state === "designing"
      ? t("designing", { name })
      : status.state === "stale"
        ? t("stale", { name })
        : t("fresh", { name })
  return (
    <button
      type="button"
      data-export-ignore
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        onOpen()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      className={cn(
        "nodrag nopan pointer-events-auto absolute -top-2 z-10 flex size-5 items-center justify-center rounded-full border border-surface-border bg-elevated text-copy-secondary shadow-card outline-none transition-colors hover:text-brand-ink focus-visible:ring-3 focus-visible:ring-ring/50",
        offset ? "right-4" : "-right-2",
      )}
    >
      {status.state === "designing" ? (
        <Loader2 aria-hidden className="size-3 animate-spin text-ai-text" />
      ) : (
        <FileText aria-hidden className="size-3" />
      )}
      {status.state === "stale" ? (
        <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full border border-elevated bg-warning" />
      ) : null}
    </button>
  )
}
