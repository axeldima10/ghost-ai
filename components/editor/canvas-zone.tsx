"use client"

import { useState, type ReactNode } from "react"

import {
  Boxes,
  Building2,
  Cloud,
  Globe,
  Group,
  Layers,
  LockKeyhole,
  Network,
  ShieldCheck,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react"

import { SelectionOutline } from "@/components/editor/canvas-inline-text"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { isNetworkZone, isZoneKind, MIN_ZONE_SIZE } from "@/lib/canvas-nodes"
import { nodeColorOf, nodePalette } from "@/lib/node-colors"
import { sketchShapePaths } from "@/lib/sketch-paths"
import { fontClassOf } from "@/lib/canvas-fonts"
import { cn } from "@/lib/utils"
import {
  DEFAULT_ZONE_KIND,
  MAX_ZONE_LABEL_LENGTH,
  type ZoneKind,
  type ZoneNode,
} from "@/types/canvas"

/** Each zone kind's icon, shared with the properties panel. */
export const ZONE_KIND_ICONS: Record<ZoneKind, (className: string) => ReactNode> = {
  region: (className) => <Globe aria-hidden className={className} />,
  "availability-zone": (className) => <Building2 aria-hidden className={className} />,
  vpc: (className) => <Cloud aria-hidden className={className} />,
  "subnet-public": (className) => <Network aria-hidden className={className} />,
  "subnet-private": (className) => <LockKeyhole aria-hidden className={className} />,
  cluster: (className) => <Boxes aria-hidden className={className} />,
  tier: (className) => <Layers aria-hidden className={className} />,
  "trust-boundary": (className) => <ShieldCheck aria-hidden className={className} />,
  group: (className) => <Group aria-hidden className={className} />,
}

/** Dash pattern of network boundaries, in both canvas styles. */
const ZONE_DASH = "8 6"

// The zone's wrapper lets pointer events through (`CanvasView`), so a press
// on its empty inside reaches the canvas (box selection, drawing tools).
// Only the title tag, the border and the resize controls take them.
const RESIZE_HANDLE_CLASS = cn(
  "pointer-events-auto! size-2! rounded-[2px]! border-[1.5px]! border-brand! bg-page!",
  "[&.left]:-translate-x-1 [&.right]:translate-x-1 [&.top]:-translate-y-1 [&.bottom]:translate-y-1",
  "after:absolute after:-inset-2 after:rounded-full after:content-['']",
)
const RESIZE_LINE_CLASS =
  "pointer-events-auto! border-transparent! [&.left]:w-2.5! [&.right]:w-2.5! [&.top]:h-2.5! [&.bottom]:h-2.5!"

/** Grab strips along the border, 8px wide, for selecting and moving the zone. */
const BORDER_STRIPS = [
  "inset-x-0 top-0 h-2",
  "inset-x-0 bottom-0 h-2",
  "inset-y-0 left-0 w-2",
  "inset-y-0 right-0 w-2",
] as const

/**
 * A zone (spec 40): a boundary showing where components run (region, VPC,
 * subnet, tier, trust boundary…). A large rounded rectangle in a very light
 * tint of its palette color, dashed for network boundaries and solid for
 * groupings, hand-drawn in the Sketch style, with a title tag in the
 * top-left corner (the kind's icon and the title, kicker style). Always
 * drawn below other nodes; resizable; no connection handles. Nodes inside it
 * are its children and move with it. Double-click the tag to rename it.
 */
export function CanvasZoneView({ id, data, selected, width, height }: NodeProps<ZoneNode>) {
  const t = useTranslations("canvas.zone")
  const { updateNodeData } = useReactFlow<ZoneNode>()
  const { style: canvasStyle } = useCanvasPreferences()
  const [editing, setEditing] = useState(false)
  const kind = isZoneKind(data.zoneKind) ? data.zoneKind : DEFAULT_ZONE_KIND
  const palette = nodePalette(nodeColorOf(data.color))
  const dashed = isNetworkZone(kind)
  const kindName = t(`kinds.${kind}`)
  const isSketch = canvasStyle === "sketch" && width !== undefined && height !== undefined

  return (
    <div className="relative size-full">
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={MIN_ZONE_SIZE.width}
        minHeight={MIN_ZONE_SIZE.height}
        handleClassName={RESIZE_HANDLE_CLASS}
        lineClassName={RESIZE_LINE_CLASS}
      />
      {selected ? <SelectionOutline /> : null}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-2xl",
          !isSketch && "border-[1.5px]",
          !isSketch && (dashed ? "border-dashed" : "border-solid"),
        )}
        style={{
          background: `color-mix(in srgb, ${palette.stroke} 5%, transparent)`,
          borderColor: `color-mix(in srgb, ${palette.stroke} 60%, transparent)`,
        }}
      />
      {isSketch ? (
        <svg
          aria-hidden
          width={width}
          height={height}
          className="absolute inset-0 overflow-visible"
          style={{ color: `color-mix(in srgb, ${palette.stroke} 70%, transparent)` }}
        >
          <path
            d={sketchShapePaths(id, "rectangle", width, height).stroke}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeDasharray={dashed ? ZONE_DASH : undefined}
            strokeLinecap="round"
          />
        </svg>
      ) : null}
      {BORDER_STRIPS.map((strip) => (
        <div key={strip} aria-hidden className={cn("pointer-events-auto absolute", strip)} />
      ))}
      <div
        className={cn(
          "pointer-events-auto absolute top-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-lg px-2 py-1",
          fontClassOf(data.font, canvasStyle),
        )}
        style={{ background: palette.fill, color: palette.text }}
        onDoubleClick={(event) => {
          event.stopPropagation()
          setEditing(true)
        }}
      >
        <span className="shrink-0" style={{ color: palette.stroke }}>
          {ZONE_KIND_ICONS[kind]("size-3.5")}
        </span>
        {editing ? (
          <input
            autoFocus
            value={data.label}
            placeholder={kindName}
            aria-label={t("label")}
            maxLength={MAX_ZONE_LABEL_LENGTH}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => updateNodeData(id, { label: event.target.value })}
            onBlur={() => setEditing(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === "Escape") {
                event.preventDefault()
                event.stopPropagation()
                setEditing(false)
              }
            }}
            size={Math.max(8, (data.label || kindName).length + 1)}
            className="nodrag nopan min-w-0 bg-transparent text-[11px] font-semibold tracking-[0.12em] uppercase outline-none placeholder:text-current placeholder:opacity-50"
          />
        ) : (
          <span
            className="truncate text-[11px] font-semibold tracking-[0.12em] uppercase select-none"
            title={data.label || kindName}
          >
            {data.label || kindName}
          </span>
        )}
      </div>
    </div>
  )
}
