"use client"

import { useEffect, useState } from "react"

import { Lock } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  Handle,
  NodeResizer,
  Position,
  useReactFlow,
  useStore,
  type NodeProps,
  type ReactFlowState,
} from "@xyflow/react"

import { ComponentIcon } from "@/components/editor/component-icon"
import { DesignBadge } from "@/components/editor/design-status"
import { NodeLabel } from "@/components/editor/node-label"
import { NodeShapeView } from "@/components/editor/node-shape"
import { useProjectDesigns } from "@/components/editor/project-designs"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { MIN_NODE_SIZE } from "@/lib/canvas-shapes"
import { isNodeLocked, nodeDisplayOf } from "@/lib/node-appearance"
import { nodeColorOf, nodePalette } from "@/lib/node-colors"
import { isComponentKind } from "@/lib/node-details"
import { componentKindOf } from "@/lib/system-components"
import { technologyName } from "@/lib/technologies"
import { cn } from "@/lib/utils"
import type { ComponentNode } from "@/types/canvas"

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

/** Gap between the node and its selection outline, in pixels. */
const SELECTION_OFFSET = 4

// Corner resize handles: small accent-outlined squares on the corners of the
// selection outline (Excalidraw-like), so they move out by its offset.
const RESIZE_HANDLE_CLASS = cn(
  "size-2! rounded-[2px]! border-[1.5px]! border-brand! bg-page!",
  "[&.left]:-translate-x-1 [&.right]:translate-x-1 [&.top]:-translate-y-1 [&.bottom]:translate-y-1",
  HIT_AREA,
)
// Edge resize lines: invisible (the selection outline marks the edges) but
// 10px wide, so the whole side can be dragged.
const RESIZE_LINE_CLASS =
  "border-transparent! [&.left]:w-2.5! [&.right]:w-2.5! [&.top]:h-2.5! [&.bottom]:h-2.5!"

// Connection handles: small white dots at the middle of each side
// (`ui-context.md`), on top of the resize lines.
const CONNECTION_HANDLE_CLASS = cn(
  "z-10 size-2.5! rounded-full! border-[1.5px]! border-(--canvas-handle-border)! bg-(--canvas-handle)! transition-opacity",
  HIT_AREA,
)

/**
 * Width-to-height ratio from which a component's icon sits left of its
 * label rather than above it: wide, short nodes have no room for a stack.
 */
const ICON_LEFT_RATIO = 1.6

const selectedNodeCount = (state: ReactFlowState) =>
  state.nodes.reduce((count, node) => count + (node.selected ? 1 : 0), 0)

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))
  )
}

/**
 * Renders a canvas node as its shape (Sketch or Clean, per this user's
 * preference) in its palette colors, with a centered, inline-editable label,
 * a light accent halo on hover, a 1.5px accent selection outline 4px out with
 * square corner resize handles, and connection handles on hover or
 * selection. Legacy hex colors render as their palette entry. Everything else
 * about it (color, shape, kind, text size…) is changed in the properties
 * panel (spec 39). A locked node shows a small lock badge and cannot be
 * resized or renamed (moving and deleting are blocked by `CanvasView`).
 * A system component (a node with a `kind`) also shows its icon (the
 * technology's logo when it has one), a subtitle (the technology's name, or
 * else its description) and, while unnamed, the kind's name as its label;
 * external kinds get a dashed outline. Logos take their brand color in the
 * both styles (a kind's own icon is outlined in Sketch). A component may be shown as an icon
 * (37a): a tile with a large icon, the label underneath.
 * Double-click the node, or press Enter while it is the only selection, to
 * edit its label. Label and size changes go through React Flow's node
 * changes, which Liveblocks syncs.
 */
export function CanvasNodeView({
  id,
  data,
  selected,
  width,
  height,
}: NodeProps<ComponentNode>) {
  const t = useTranslations("canvas.components.kinds")
  const tNode = useTranslations("canvas.node")
  const { updateNodeData } = useReactFlow<ComponentNode>()
  const { style: canvasStyle } = useCanvasPreferences()
  const color = nodeColorOf(data.color)
  const locked = isNodeLocked(data)
  const [editingState, setEditing] = useState(false)
  // A node locked while it is being renamed (by someone else) stops editing.
  const editing = editingState && !locked
  const onlySelection = useStore(selectedNodeCount) === 1 && selected
  // Guard against a kind this version does not know (a newer client's data).
  const kind = isComponentKind(data.kind) ? componentKindOf(data.kind) : null
  const subtitle = data.tech ? technologyName(data.tech) : data.description
  const display = nodeDisplayOf(data, kind !== null)
  // Its low-level design (spec 53); none outside a workspace (template previews).
  const designs = useProjectDesigns()
  const design = designs?.statusOf(id) ?? null
  const isWide =
    width !== undefined && height !== undefined && width / height >= ICON_LEFT_RATIO

  useEffect(() => {
    if (!onlySelection || editing || locked) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      setEditing(true)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onlySelection, editing, locked])

  return (
    <div
      // React Flow marks only draggable nodes `nopan`; a locked node needs it
      // too, or a double-click on it would zoom the canvas.
      className={cn("group relative size-full", locked && "nopan")}
      onDoubleClick={(event) => {
        event.stopPropagation()
        if (!locked) setEditing(true)
      }}
    >
      <NodeResizer
        isVisible={selected && !editing && !locked}
        minWidth={MIN_NODE_SIZE.width}
        minHeight={MIN_NODE_SIZE.height}
        handleClassName={RESIZE_HANDLE_CLASS}
        lineClassName={RESIZE_LINE_CLASS}
      />
      {selected && !editing ? (
        <div
          aria-hidden
          data-export-ignore
          className="pointer-events-none absolute rounded-[3px] border-[1.5px] border-brand"
          style={{ inset: -SELECTION_OFFSET }}
        />
      ) : null}
      <NodeShapeView
        shape={data.shape}
        color={color}
        variant={canvasStyle}
        font={data.font}
        dashed={kind?.dashed}
        sketchId={id}
        width={width}
        height={height}
        display={display}
        icon={
          kind ? (
            <ComponentIcon
              kind={kind.id}
              tech={data.tech}
              variant={canvasStyle === "sketch" ? "mono" : "color"}
              ink={nodePalette(color).stroke}
            />
          ) : undefined
        }
        iconPlacement={isWide ? "left" : "top"}
        subtitle={subtitle}
        textSize={data.textSize}
      >
        <NodeLabel
          label={data.label}
          fallback={kind ? t(kind.id) : undefined}
          editing={editing}
          onChange={(label) => updateNodeData(id, { label })}
          onStopEditing={() => setEditing(false)}
        />
      </NodeShapeView>
      {locked ? (
        <span
          role="img"
          aria-label={tNode("locked")}
          title={tNode("locked")}
          className="pointer-events-auto absolute -top-2 -right-2 z-10 flex size-5 items-center justify-center rounded-full border border-surface-border bg-elevated text-copy-secondary shadow-card"
        >
          <Lock aria-hidden className="size-3" />
        </span>
      ) : null}
      {design && design.state !== "none" && designs ? (
        <DesignBadge
          status={design}
          name={data.label || (kind ? t(kind.id) : "")}
          offset={locked}
          onOpen={() => designs.openDesign(id)}
        />
      ) : null}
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
