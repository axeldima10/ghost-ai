"use client"

import { useRef, type DragEvent } from "react"

import {
  Circle,
  Cylinder,
  Diamond,
  Hexagon,
  Pill,
  RectangleHorizontal,
  type LucideIcon,
} from "lucide-react"

import { ShapeDragPreview } from "@/components/editor/shape-drag-preview"
import { createShapeDragPayload, SHAPE_DRAG_MIME } from "@/lib/canvas-shapes"
import { NODE_SHAPES, type NodeShape } from "@/types/canvas"

const SHAPE_ICONS: Record<NodeShape, LucideIcon> = {
  rectangle: RectangleHorizontal,
  diamond: Diamond,
  circle: Circle,
  pill: Pill,
  cylinder: Cylinder,
  hexagon: Hexagon,
}

/** Floating toolbar at the bottom of the canvas; drag a shape onto the canvas to add a node. */
export function ShapePanel() {
  // Drag previews must already be in the DOM when the drag starts.
  const previewRefs = useRef<Partial<Record<NodeShape, HTMLDivElement>>>({})

  function handleDragStart(event: DragEvent<HTMLButtonElement>, shape: NodeShape) {
    const payload = createShapeDragPayload(shape)
    event.dataTransfer.setData(SHAPE_DRAG_MIME, JSON.stringify(payload))
    event.dataTransfer.effectAllowed = "move"

    // Hold the ghost by its center: the drop centers the new node on the cursor.
    const preview = previewRefs.current[shape]
    if (preview) {
      event.dataTransfer.setDragImage(
        preview,
        payload.width / 2,
        payload.height / 2,
      )
    }
  }

  return (
    <>
      <div
        role="toolbar"
        aria-label="Shapes"
        className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-surface-border bg-surface/90 p-1.5 shadow-lg backdrop-blur"
      >
        {NODE_SHAPES.map((shape) => {
          const Icon = SHAPE_ICONS[shape]
          return (
            <button
              key={shape}
              type="button"
              draggable
              onDragStart={(event) => handleDragStart(event, shape)}
              aria-label={`Drag ${shape} onto the canvas`}
              title={shape}
              className="flex size-9 cursor-grab items-center justify-center rounded-full text-copy-muted transition-colors hover:bg-subtle hover:text-copy-primary active:cursor-grabbing"
            >
              <Icon className="size-5" />
            </button>
          )
        })}
      </div>
      {/* Off-screen but rendered, as `setDragImage` needs a laid-out element. */}
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 -left-[9999px] flex flex-col gap-4"
      >
        {NODE_SHAPES.map((shape) => (
          <ShapeDragPreview
            key={shape}
            shape={shape}
            ref={(element) => {
              if (element) previewRefs.current[shape] = element
              else delete previewRefs.current[shape]
            }}
          />
        ))}
      </div>
    </>
  )
}
