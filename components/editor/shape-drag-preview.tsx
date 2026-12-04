"use client"

import type { Ref } from "react"

import { NodeShapeView } from "@/components/editor/node-shape"
import { DEFAULT_SHAPE_SIZES } from "@/lib/canvas-shapes"
import { DEFAULT_NODE_COLOR, NODE_COLORS, type NodeShape } from "@/types/canvas"

export interface ShapeDragPreviewProps {
  shape: NodeShape
  ref?: Ref<HTMLDivElement>
}

/**
 * Ghost of a shape at the size and color it gets when dropped. Rendered
 * off-screen and handed to `DataTransfer.setDragImage`, so the browser draws
 * it under the cursor for the drag and removes it on drop or cancel.
 */
export function ShapeDragPreview({ shape, ref }: ShapeDragPreviewProps) {
  const { width, height } = DEFAULT_SHAPE_SIZES[shape]
  return (
    <div ref={ref} style={{ width, height }} className="opacity-80">
      <NodeShapeView
        shape={shape}
        fill={DEFAULT_NODE_COLOR}
        textColor={NODE_COLORS[0].text}
        selected
      />
    </div>
  )
}
