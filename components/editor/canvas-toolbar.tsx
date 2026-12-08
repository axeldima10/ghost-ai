"use client"

import { Fragment, useRef, type DragEvent } from "react"

import {
  Circle,
  Cylinder,
  Diamond,
  Hand,
  Library,
  Lock,
  LockOpen,
  MousePointer2,
  MoveUpRight,
  Redo2,
  RectangleHorizontal,
  StickyNote,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { ShapeDragPreview } from "@/components/editor/shape-drag-preview"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { CanvasHistory } from "@/components/editor/canvas-view"
import type { CanvasToolState } from "@/hooks/use-canvas-tool"
import { createShapeDragPayload, SHAPE_DRAG_MIME } from "@/lib/canvas-shapes"
import {
  CANVAS_TOOLS,
  isToolAvailable,
  shapeOfTool,
  TOOL_LOCK_KEY,
  type CanvasTool,
  type CanvasToolId,
} from "@/lib/canvas-tools"
import { cn } from "@/lib/utils"
import type { NodeShape } from "@/types/canvas"

const TOOL_ICONS: Record<CanvasToolId, LucideIcon> = {
  select: MousePointer2,
  hand: Hand,
  library: Library,
  rectangle: RectangleHorizontal,
  diamond: Diamond,
  ellipse: Circle,
  cylinder: Cylinder,
  connector: MoveUpRight,
  text: Type,
  note: StickyNote,
}

/** Tool-bar groups, separated by a hairline. */
const TOOL_GROUPS: readonly (readonly CanvasToolId[])[] = [
  ["select", "hand"],
  ["library"],
  ["rectangle", "diamond", "ellipse", "cylinder"],
  ["connector"],
  ["text", "note"],
]

const TOOLS_BY_ID = Object.fromEntries(
  CANVAS_TOOLS.map((tool) => [tool.id, tool]),
) as Record<CanvasToolId, CanvasTool>

const SHAPES = CANVAS_TOOLS.flatMap((tool) =>
  "shape" in tool ? [tool.shape] : [],
)

const buttonClass =
  "relative flex size-9 shrink-0 items-center justify-center rounded-xl text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-accent-dim aria-pressed:text-brand-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent"

interface CanvasToolbarProps {
  tools: CanvasToolState
  /** Undo / redo, shown in the bar on small screens only (bottom bar). */
  history: CanvasHistory
  /** Slides the bar away (play mode, spec 47). */
  hidden?: boolean
}

/**
 * The tool island: top-center on md+ screens, the single bottom bar below
 * `md` (with undo / redo). Each tool shows its number in a corner and its
 * name and shortcuts in a tooltip; shape tools can also be dragged onto the
 * canvas.
 */
export function CanvasToolbar({ tools, history, hidden = false }: CanvasToolbarProps) {
  const t = useTranslations("canvas.tools")
  const tControls = useTranslations("canvas.controls")
  // Drag previews must already be in the DOM when the drag starts.
  const previewRefs = useRef<Partial<Record<NodeShape, HTMLDivElement>>>({})

  function handleDragStart(event: DragEvent<HTMLButtonElement>, shape: NodeShape) {
    const payload = createShapeDragPayload(shape)
    event.dataTransfer.setData(SHAPE_DRAG_MIME, JSON.stringify(payload))
    event.dataTransfer.effectAllowed = "move"
    // Hold the ghost by its center: the drop centers the new node on the cursor.
    const preview = previewRefs.current[shape]
    if (preview) {
      event.dataTransfer.setDragImage(preview, payload.width / 2, payload.height / 2)
    }
  }

  function isActive(id: CanvasToolId) {
    return id === "library" ? tools.isLibraryOpen : tools.tool === id
  }

  return (
    <TooltipProvider delay={300}>
      <div
        role="toolbar"
        aria-label={t("label")}
        data-coach="toolbar"
        inert={hidden}
        className={cn(
          "glass island-enter absolute z-30 flex items-center gap-0.5 overflow-x-auto rounded-2xl p-1 transition-[opacity,translate] duration-(--duration-slow) ease-out-expo [scrollbar-width:none] max-md:inset-x-3 max-md:bottom-16 md:top-3 md:left-1/2 md:-translate-x-1/2",
          hidden && "pointer-events-none opacity-0 max-md:translate-y-16 md:-translate-y-16",
        )}
      >
        {TOOL_GROUPS.map((group, index) => (
          <Fragment key={group[0]}>
            {index > 0 && <Divider />}
            {group.map((id) => {
              const tool = TOOLS_BY_ID[id]
              const shape = shapeOfTool(id)
              return (
                <ToolButton
                  key={id}
                  tool={tool}
                  isActive={isActive(id)}
                  onSelect={() => tools.selectTool(id)}
                  onDragStart={
                    shape ? (event) => handleDragStart(event, shape) : undefined
                  }
                />
              )
            })}
          </Fragment>
        ))}
        <Divider />
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-pressed={tools.isLocked}
                aria-label={t("lock")}
                onClick={tools.toggleLock}
                className={buttonClass}
              />
            }
          >
            {tools.isLocked ? (
              <Lock className="size-4" />
            ) : (
              <LockOpen className="size-4" />
            )}
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t("lockHint", { key: TOOL_LOCK_KEY.toUpperCase() })}
          </TooltipContent>
        </Tooltip>
        <div className="flex items-center gap-0.5 md:hidden">
          <Divider />
          <button
            type="button"
            onClick={history.undo}
            disabled={!history.canUndo}
            aria-label={tControls("undo")}
            className={cn(buttonClass, "disabled:opacity-40")}
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={history.redo}
            disabled={!history.canRedo}
            aria-label={tControls("redo")}
            className={cn(buttonClass, "disabled:opacity-40")}
          >
            <Redo2 className="size-4" />
          </button>
        </div>
      </div>
      {/* Off-screen but rendered, as `setDragImage` needs a laid-out element. */}
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 -left-[9999px] flex flex-col gap-4"
      >
        {SHAPES.map((shape) => (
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
    </TooltipProvider>
  )
}

function Divider() {
  return <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-surface-border" />
}

interface ToolButtonProps {
  tool: CanvasTool
  isActive: boolean
  onSelect: () => void
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void
}

function ToolButton({ tool, isActive, onSelect, onDragStart }: ToolButtonProps) {
  const t = useTranslations("canvas.tools")
  const Icon = TOOL_ICONS[tool.id]
  const name = t(`names.${tool.id}`)
  const available = isToolAvailable(tool)
  const hint = t("hint", {
    name,
    key: tool.key.toUpperCase(),
    digit: tool.digit,
  })

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={name}
            aria-keyshortcuts={`${tool.key.toUpperCase()} ${tool.digit}`}
            aria-pressed={available ? isActive : undefined}
            aria-disabled={available ? undefined : true}
            onClick={available ? onSelect : undefined}
            data-coach={tool.id === "library" ? "library" : undefined}
            draggable={onDragStart !== undefined}
            onDragStart={onDragStart}
            className={cn(buttonClass, onDragStart && "active:cursor-grabbing")}
          />
        }
      >
        <Icon className="size-4" />
        <span
          aria-hidden
          className="tabular absolute right-1 bottom-0.5 text-[0.55rem] leading-none text-copy-faint"
        >
          {tool.digit}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {available ? hint : t("soon", { name })}
      </TooltipContent>
    </Tooltip>
  )
}
