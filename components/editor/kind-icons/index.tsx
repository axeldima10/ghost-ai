import type { CSSProperties, ReactElement } from "react"

import { CLIENT_ICONS, EDGE_ICONS } from "@/components/editor/kind-icons/clients-edge"
import { COMPUTE_ICONS, DATA_ICONS } from "@/components/editor/kind-icons/compute-data"
import {
  EXTERNAL_ICONS,
  MESSAGING_ICONS,
  PLATFORM_ICONS,
} from "@/components/editor/kind-icons/messaging-platform-external"
import { cn } from "@/lib/utils"
import type { ComponentKind } from "@/types/canvas"

/** Every kind's drawing (spec 48): a 48 × 48 grid, drawn for Ghost AI. */
export const KIND_ICON_DRAWINGS: Record<ComponentKind, ReactElement> = {
  ...CLIENT_ICONS,
  ...EDGE_ICONS,
  ...COMPUTE_ICONS,
  ...DATA_ICONS,
  ...MESSAGING_ICONS,
  ...PLATFORM_ICONS,
  ...EXTERNAL_ICONS,
}

export interface KindIconProps {
  kind: ComponentKind
  /** Outline color (the palette stroke); the current text color otherwise. */
  ink?: string
  /** Outlines only, no tones (the Sketch style). */
  outline?: boolean
  className?: string
}

/**
 * A component kind's illustrated icon (spec 48): two tones of one color,
 * so it follows its node's palette. Decorative: the name is always shown
 * next to it.
 */
export function KindIcon({ kind, ink, outline = false, className }: KindIconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 48 48"
      data-kind-icon={kind}
      data-outline={outline ? "" : undefined}
      className={cn("ki size-4 shrink-0", className)}
      style={ink ? ({ "--ki-ink": ink } as CSSProperties) : undefined}
    >
      {KIND_ICON_DRAWINGS[kind]}
    </svg>
  )
}
