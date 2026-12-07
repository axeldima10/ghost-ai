"use client"

import type { Ref } from "react"

import { NodeShapeView } from "@/components/editor/node-shape"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { DEFAULT_SHAPE_SIZES } from "@/lib/canvas-shapes"
import { DEFAULT_NODE_COLOR, type NodeShape } from "@/types/canvas"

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
  const { style } = useCanvasPreferences()
  return (
    <div ref={ref} style={{ width, height }} className="opacity-80">
      <NodeShapeView
        shape={shape}
        color={DEFAULT_NODE_COLOR}
        variant={style}
        sketchId={shape}
        width={width}
        height={height}
      />
    </div>
  )
}
