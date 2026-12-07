"use client"

import { EDGE_COLOR, EDGE_STROKE_WIDTH } from "@/components/editor/canvas-edge"
import { NodeShapeView } from "@/components/editor/node-shape"
import type { CanvasDraft } from "@/hooks/use-canvas-pointer-tools"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { DEFAULT_NODE_COLOR } from "@/types/canvas"

/** Seed of the draft's Sketch strokes (it has no node ID yet). */
const DRAFT_SKETCH_ID = "draft"

/**
 * What is being drawn with a tool, over the canvas: the shape at its dragged
 * size, or the connector's line from the source node to the pointer.
 */
export function CanvasDraftOverlay({ draft }: { draft: CanvasDraft | null }) {
  const { style } = useCanvasPreferences()
  if (!draft) return null

  if (draft.kind === "shape") {
    const { x, y, width, height } = draft.rect
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute z-10 opacity-70"
        style={{ left: x, top: y, width, height }}
      >
        <NodeShapeView
          shape={draft.shape}
          color={DEFAULT_NODE_COLOR}
          variant={style}
          sketchId={DRAFT_SKETCH_ID}
          width={width}
          height={height}
        />
      </div>
    )
  }

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible"
    >
      <line
        x1={draft.from.x}
        y1={draft.from.y}
        x2={draft.to.x}
        y2={draft.to.y}
        stroke={EDGE_COLOR}
        strokeWidth={EDGE_STROKE_WIDTH}
        strokeDasharray="6 4"
        strokeLinecap="round"
      />
      <circle cx={draft.to.x} cy={draft.to.y} r={4} className="fill-brand" />
    </svg>
  )
}
