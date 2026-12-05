"use client"

import { useEffect, useState } from "react"

import {
  Handle,
  NodeResizer,
  Position,
  useReactFlow,
  useStore,
  type NodeProps,
  type ReactFlowState,
} from "@xyflow/react"

import { NodeColorToolbar } from "@/components/editor/node-color-toolbar"
import { NodeLabel } from "@/components/editor/node-label"
import { NodeShapeView } from "@/components/editor/node-shape"
import { MIN_NODE_SIZE } from "@/lib/canvas-shapes"
import { cn } from "@/lib/utils"
import { NODE_COLORS, type CanvasNode } from "@/types/canvas"

const HANDLE_POSITIONS = [
  Position.Top,
  Position.Right,
  Position.Bottom,
  Position.Left,
] as const

// React Flow styles its handles and resize controls with its own class
// selectors, hence the `!` overrides. Each control gets an invisible `after:`
// hit area much larger than the dot, so it is easy to grab.
const HIT_AREA = "after:absolute after:-inset-2 after:rounded-full after:content-['']"

// Corner resize handles: small round brand-outlined dots.
const RESIZE_HANDLE_CLASS = cn(
  "size-2.5! rounded-full! border-[1.5px]! border-brand! bg-page!",
  HIT_AREA,
)
// Edge resize lines: invisible (the selected border marks the edges) but
// 10px wide, so the whole side can be dragged.
const RESIZE_LINE_CLASS =
  "border-transparent! [&.left]:w-2.5! [&.right]:w-2.5! [&.top]:h-2.5! [&.bottom]:h-2.5!"

// Connection handles: small white dots at the middle of each side
// (`ui-context.md`), on top of the resize lines.
const CONNECTION_HANDLE_CLASS = cn(
  "z-10 size-2.5! rounded-full! border-[1.5px]! border-page! bg-[#f8fafc]! transition-opacity",
  HIT_AREA,
)

const selectedNodeCount = (state: ReactFlowState) =>
  state.nodes.reduce((count, node) => count + (node.selected ? 1 : 0), 0)

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))
  )
}

function textColorFor(fill: string): string {
  return (NODE_COLORS.find((color) => color.fill === fill) ?? NODE_COLORS[0])
    .text
}

/**
 * Renders a canvas node as its shape with a centered, inline-editable label,
 * resize handles when selected, a color toolbar while it is the only
 * selection, and connection handles on hover or selection.
 * Double-click the node, or press Enter while it is the only selection, to
 * edit its label. Label, color and size changes go through React Flow's node
 * changes, which Liveblocks syncs.
 */
export function CanvasNodeView({ id, data, selected }: NodeProps<CanvasNode>) {
  const { updateNodeData } = useReactFlow<CanvasNode>()
  const [editing, setEditing] = useState(false)
  const onlySelection = useStore(selectedNodeCount) === 1 && selected

  useEffect(() => {
    if (!onlySelection || editing) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      setEditing(true)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onlySelection, editing])

  return (
    <div
      className="group size-full"
      onDoubleClick={(event) => {
        event.stopPropagation()
        setEditing(true)
      }}
    >
      <NodeColorToolbar
        isVisible={onlySelection && !editing}
        value={data.color}
        onChange={(color) => updateNodeData(id, { color })}
      />
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={MIN_NODE_SIZE.width}
        minHeight={MIN_NODE_SIZE.height}
        handleClassName={RESIZE_HANDLE_CLASS}
        lineClassName={RESIZE_LINE_CLASS}
      />
      <NodeShapeView
        shape={data.shape}
        fill={data.color}
        textColor={textColorFor(data.color)}
        selected={selected}
      >
        <NodeLabel
          label={data.label}
          editing={editing}
          onChange={(label) => updateNodeData(id, { label })}
          onStopEditing={() => setEditing(false)}
        />
      </NodeShapeView>
      {HANDLE_POSITIONS.map((position) => (
        <Handle
          key={position}
          id={position}
          type="source"
          position={position}
          className={cn(
            CONNECTION_HANDLE_CLASS,
            editing
              ? "pointer-events-none opacity-0"
              : selected
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100",
          )}
        />
      ))}
    </div>
  )
}
