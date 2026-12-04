"use client"

import type { DragEvent } from "react"

import {
  Circle,
  Cylinder,
  Diamond,
  Hexagon,
  Pill,
  RectangleHorizontal,
  type LucideIcon,
} from "lucide-react"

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

function handleDragStart(event: DragEvent<HTMLButtonElement>, shape: NodeShape) {
  event.dataTransfer.setData(
    SHAPE_DRAG_MIME,
    JSON.stringify(createShapeDragPayload(shape)),
  )
  event.dataTransfer.effectAllowed = "move"
}

/** Floating toolbar at the bottom of the canvas; drag a shape onto the canvas to add a node. */
export function ShapePanel() {
  return (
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
  )
}
