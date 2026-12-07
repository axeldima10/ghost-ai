import type { ReactNode } from "react"

import type { ArrowHead } from "@/types/canvas"

/**
 * SVG markers for edge ends (spec 38), defined once per canvas and shared by
 * every edge: open arrow, filled triangle, dot and bar. They are colored with
 * the `--canvas-edge` token, so they follow the theme, and use
 * `auto-start-reverse`, so the same marker points outward at either end.
 * `userSpaceOnUse` keeps their size independent of the stroke width.
 */

const EDGE_COLOR = "var(--canvas-edge)"

const MARKER_ID_PREFIX = "ghost-edge-head-"

/** The `marker-start` / `marker-end` value for a head; none for `none`. */
export function edgeMarkerUrl(head: ArrowHead): string | undefined {
  return head === "none" ? undefined : `url(#${MARKER_ID_PREFIX}${head})`
}

const strokeStyle = {
  fill: "none",
  stroke: EDGE_COLOR,
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const

const fillStyle = {
  fill: EDGE_COLOR,
  stroke: EDGE_COLOR,
  strokeWidth: 1,
  strokeLinejoin: "round",
} as const

const HEADS: Record<Exclude<ArrowHead, "none">, ReactNode> = {
  arrow: <polyline points="-9,-5 0,0 -9,5" style={strokeStyle} />,
  triangle: <polygon points="-10,-5 0,0 -10,5" style={fillStyle} />,
  dot: <circle cx={-3.5} cy={0} r={3.5} style={fillStyle} />,
  bar: <line x1={-0.75} y1={-6} x2={-0.75} y2={6} style={strokeStyle} />,
}

export function EdgeMarkerDefs() {
  return (
    <svg aria-hidden className="pointer-events-none absolute size-0 overflow-hidden">
      <defs>
        {Object.entries(HEADS).map(([head, shape]) => (
          <marker
            key={head}
            id={`${MARKER_ID_PREFIX}${head}`}
            viewBox="-12 -7 14 14"
            refX={0}
            refY={0}
            markerWidth={14}
            markerHeight={14}
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
            overflow="visible"
          >
            {shape}
          </marker>
        ))}
      </defs>
    </svg>
  )
}
