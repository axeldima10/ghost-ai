"use client"

import { ViewportPortal } from "@xyflow/react"

import type { AlignmentGuide } from "@/lib/alignment-guides"

/**
 * The alignment guide lines while dragging (spec 43), drawn in canvas
 * coordinates inside the viewport, in the accent, 1px at every zoom.
 */
export function AlignmentGuides({ guides }: { guides: readonly AlignmentGuide[] }) {
  if (guides.length === 0) return null
  return (
    <ViewportPortal>
      <svg
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 overflow-visible"
        width={1}
        height={1}
        style={{ zIndex: 1000 }}
      >
        {guides.map((guide, index) =>
          guide.orientation === "vertical" ? (
            <line
              key={index}
              x1={guide.at}
              x2={guide.at}
              y1={guide.from}
              y2={guide.to}
              style={{ stroke: "var(--accent-primary)" }}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            <line
              key={index}
              x1={guide.from}
              x2={guide.to}
              y1={guide.at}
              y2={guide.at}
              style={{ stroke: "var(--accent-primary)" }}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ),
        )}
      </svg>
    </ViewportPortal>
  )
}
