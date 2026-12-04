"use client"

import { Handle, Position, type NodeProps } from "@xyflow/react"

import { cn } from "@/lib/utils"
import { NODE_COLORS, type CanvasNode } from "@/types/canvas"

const HANDLE_POSITIONS = [
  Position.Top,
  Position.Right,
  Position.Bottom,
  Position.Left,
] as const

function textColorFor(fill: string): string {
  return (NODE_COLORS.find((color) => color.fill === fill) ?? NODE_COLORS[0])
    .text
}

/**
 * Renders a canvas node. Every shape is a bordered rectangle with its label
 * centered for now; shape-specific visuals come later.
 */
export function CanvasNodeView({ data, selected }: NodeProps<CanvasNode>) {
  return (
    <div
      className={cn(
        "group flex size-full items-center justify-center rounded-xl border px-3 text-center text-sm",
        selected ? "border-brand" : "border-surface-border-subtle",
      )}
      style={{ backgroundColor: data.color, color: textColorFor(data.color) }}
    >
      <span className="line-clamp-3 break-words">{data.label}</span>
      {HANDLE_POSITIONS.map((position) => (
        <Handle
          key={position}
          id={position}
          type="source"
          position={position}
          className="opacity-0 transition-opacity group-hover:opacity-100"
        />
      ))}
    </div>
  )
}
