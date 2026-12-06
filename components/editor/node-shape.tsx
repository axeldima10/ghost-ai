import { useMemo, type CSSProperties, type ReactNode } from "react"

import type { CanvasStyle } from "@/lib/canvas-preferences"
import { nodePalette } from "@/lib/node-colors"
import { sketchShapePaths } from "@/lib/sketch-paths"
import { cn } from "@/lib/utils"
import {
  DEFAULT_NODE_DISPLAY,
  DEFAULT_NODE_TEXT_SIZE,
  type NodeColor,
  type NodeDisplay,
  type NodeShape,
  type NodeTextSize,
} from "@/types/canvas"

/** Shapes drawn with CSS borders and radii (Clean style). */
const CSS_SHAPE_CLASSES: Partial<Record<NodeShape, string>> = {
  rectangle: "rounded-xl",
  pill: "rounded-full",
  // An ellipse, not `rounded-full`, so a non-square circle stays round rather
  // than turning into a pill.
  circle: "rounded-[50%]",
}

/**
 * Outlines of the SVG shapes in a 100×100 view box. The SVG stretches to the
 * node's size (`preserveAspectRatio="none"`) while strokes keep a constant
 * width (`vector-effect: non-scaling-stroke`).
 */
export const SVG_SHAPE_PATHS: Partial<Record<NodeShape, string>> = {
  diamond: "M50 0 L100 50 L50 100 L0 50 Z",
  hexagon: "M25 0 L75 0 L100 50 L75 100 L25 100 L0 50 Z",
  cylinder: "M0 10 A50 10 0 0 1 100 10 V90 A50 10 0 0 1 0 90 Z",
  // A cylinder on its side: rounded ends left and right.
  queue: "M10 0 H90 A10 50 0 0 1 90 100 H10 A10 50 0 0 1 10 0 Z",
}

/**
 * Extra strokes drawn over a filled SVG shape: the cylinder's top rim and
 * the queue's right-hand rim.
 */
export const SVG_SHAPE_DETAILS: Partial<Record<NodeShape, string>> = {
  cylinder: "M0 10 A50 10 0 0 0 100 10",
  queue: "M90 0 A10 50 0 0 0 90 100",
}

/**
 * Inner padding that keeps the label within the visible part of the shape.
 * Proportional insets use container units of the shape box (`cqw` = 1% of
 * its width, `cqh` = 1% of its height): CSS `%` padding is always relative
 * to width, which over-pads the vertical sides of short, wide nodes.
 */
const LABEL_INSET_CLASSES: Record<NodeShape, string> = {
  rectangle: "px-3 py-2",
  pill: "px-5 py-2",
  circle: "p-3",
  diamond: "px-[22cqw] py-[22cqh]",
  hexagon: "px-[18cqw] py-2",
  cylinder: "px-3 pt-[22cqh] pb-[12cqh]",
  queue: "py-2 pr-[22cqw] pl-[12cqw]",
}

/**
 * Label size per text size (spec 39), scaling with the node within each
 * range: small 12–14px, medium 14–18px (spec 36), large 18–26px.
 */
const TEXT_SIZE_CLASSES: Record<NodeTextSize, string> = {
  s: "text-[clamp(12px,calc(6px+5cqmin),14px)]",
  m: "text-[clamp(14px,calc(8px+6cqmin),18px)]",
  l: "text-[clamp(18px,calc(10px+8cqmin),26px)]",
}

/** Status dot colors (the status slot, filled by later specs). */
const STATUS_TONE_CLASSES = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  info: "bg-info",
} as const

export type NodeStatusTone = keyof typeof STATUS_TONE_CLASSES

export interface NodeStatus {
  tone: NodeStatusTone
  /** Accessible name of the dot (translated by the caller). */
  label: string
}

/** Stroke width of the shape outline, in pixels, in both styles. */
const STROKE_WIDTH = 1.5

/** Dash pattern of a dashed outline (external services), in pixels. */
const DASH_ARRAY = "6 4"

/** Smallest and largest icon tile (icon display), in pixels. */
const ICON_TILE_MIN = 32
const ICON_TILE_MAX = 112

/**
 * Side of the icon tile of a node shown as an icon (37a): the node's
 * width, or half its height (the rest holds two lines of label and the
 * subtitle), within 32–112px.
 */
export function iconTileSize(width = 144, height = 144): number {
  const side = Math.min(width, height * 0.5)
  return Math.round(Math.min(ICON_TILE_MAX, Math.max(ICON_TILE_MIN, side)))
}

/** Selector of the padded box the label lives in; `NodeLabel` measures it. */
export const LABEL_BOX_SELECTOR = "[data-label-box]"

/** Selector of the box the label may grow into; `NodeLabel` clamps to it. */
export const LABEL_SLOT_SELECTOR = "[data-label-slot]"

export interface NodeShapeViewProps {
  shape: NodeShape
  color: NodeColor
  /** Sketch (rough.js strokes, Excalifont) or Clean (crisp, Geist). */
  variant: CanvasStyle
  /** Dashed outline: a service run by someone else (external kinds). */
  dashed?: boolean
  /** Seeds the Sketch strokes, so they stay the same: the node ID. */
  sketchId: string
  /**
   * The node's size in pixels. Sketch strokes are drawn at this size; without
   * it the shape is drawn Clean.
   */
  width?: number
  height?: number
  /**
   * How the node is drawn: its shape with the content inside (default), or
   * (`icon`) a tile holding a large `icon` with the label underneath.
   */
  display?: NodeDisplay
  /** Optional icon slot, above the label or on its left (in the tile when shown as an icon). */
  icon?: ReactNode
  iconPlacement?: "top" | "left"
  /** Optional one-line subtitle under the label (Geist Mono, muted). */
  subtitle?: string
  /** Optional status dot. */
  status?: NodeStatus
  /** Label size; medium by default. */
  textSize?: NodeTextSize
  className?: string
  /** The label. */
  children?: ReactNode
}

/**
 * Draws a node shape filling its parent box in its palette colors, with the
 * node's content slots centered inside: optional icon, the label (children),
 * optional subtitle and status dot. The slots render nothing until given.
 * Label size scales with the node (14–18px for medium text; small and large
 * text use their own ranges). Inside a `group` element the
 * shape glows faintly in the accent on hover.
 */
export function NodeShapeView({
  shape,
  color,
  variant,
  dashed = false,
  sketchId,
  width,
  height,
  display = DEFAULT_NODE_DISPLAY,
  icon,
  iconPlacement = "top",
  subtitle,
  status,
  textSize = DEFAULT_NODE_TEXT_SIZE,
  className,
  children,
}: NodeShapeViewProps) {
  const palette = nodePalette(color)
  const isSketch = variant === "sketch" && width !== undefined && height !== undefined

  if (display === "icon" && icon) {
    return (
      <IconDisplay
        color={color}
        variant={variant}
        dashed={dashed}
        sketchId={sketchId}
        width={width}
        height={height}
        icon={icon}
        subtitle={subtitle}
        status={status}
        textSize={textSize}
        className={className}
      >
        {children}
      </IconDisplay>
    )
  }

  return (
    <div
      data-shape={shape}
      data-variant={isSketch ? "sketch" : "clean"}
      // A size container, so the label box's `cqw` / `cqh` insets and the
      // label size resolve against this box. Nodes always have a size.
      className={cn(
        "relative size-full text-center leading-snug @container-size",
        variant === "sketch" ? "font-sketch" : "font-sans",
        className,
      )}
      style={{ color: palette.text }}
    >
      <div
        aria-hidden
        className="absolute inset-0 transition-[filter] duration-(--duration-fast) group-hover:drop-shadow-[0_0_6px_var(--canvas-halo)]"
      >
        {isSketch ? (
          <SketchShape
            id={sketchId}
            shape={shape}
            width={width}
            height={height}
            fill={palette.fill}
            stroke={palette.stroke}
            dashed={dashed}
          />
        ) : (
          <CleanShape
            shape={shape}
            fill={palette.fill}
            stroke={palette.stroke}
            dashed={dashed}
          />
        )}
      </div>
      <div
        data-label-box=""
        className={cn(
          "absolute inset-0 flex items-center justify-center",
          // Here, not on the container above: container units on the
          // container itself resolve against an outer container (or the
          // viewport), not this node.
          TEXT_SIZE_CLASSES[textSize] ?? TEXT_SIZE_CLASSES[DEFAULT_NODE_TEXT_SIZE],
          LABEL_INSET_CLASSES[shape],
        )}
      >
        <div
          className={cn(
            "relative flex max-h-full w-full min-w-0 items-center justify-center gap-1.5",
            // A row has no height of its own: give it the box's, so the
            // label column's `max-h-full` (and its clamp) applies.
            icon && iconPlacement === "left" ? "h-full flex-row" : "flex-col",
          )}
        >
          {icon ? (
            <span aria-hidden className="flex shrink-0 [&_svg]:size-[clamp(16px,calc(4px+12cqmin),26px)]">
              {icon}
            </span>
          ) : null}
          <div className="flex max-h-full min-h-0 w-full min-w-0 flex-col items-center">
            <div data-label-slot="" className="relative min-h-0 w-full min-w-0 shrink">
              {children}
            </div>
            {subtitle ? (
              <p className="w-full shrink-0 truncate font-mono text-[11px] leading-4 opacity-75">
                {subtitle}
              </p>
            ) : null}
          </div>
          {status ? (
            <span
              role="img"
              aria-label={status.label}
              className={cn(
                "absolute -top-1 -right-1 size-2 rounded-full",
                STATUS_TONE_CLASSES[status.tone],
              )}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

/**
 * A component shown as an icon (37a): a rounded tile in the palette colors
 * (hand-drawn in Sketch, dashed for external kinds) holding the icon at
 * about half the tile's size, and the label with its subtitle underneath, on
 * the canvas itself. The label keeps the node's text size range.
 */
function IconDisplay({
  color,
  variant,
  dashed = false,
  sketchId,
  width,
  height,
  icon,
  subtitle,
  status,
  textSize = DEFAULT_NODE_TEXT_SIZE,
  className,
  children,
}: Omit<NodeShapeViewProps, "shape" | "display" | "iconPlacement">) {
  const palette = nodePalette(color)
  const tile = iconTileSize(width, height)
  const isSketch = variant === "sketch" && width !== undefined && height !== undefined

  return (
    <div
      data-shape="icon"
      data-variant={isSketch ? "sketch" : "clean"}
      className={cn(
        "relative flex size-full flex-col items-center text-center leading-snug @container-size",
        variant === "sketch" ? "font-sketch" : "font-sans",
        className,
      )}
      style={{ color: palette.text }}
    >
      <div
        data-icon-tile=""
        className="relative flex shrink-0 items-center justify-center"
        style={{ width: tile, height: tile }}
      >
        <div
          aria-hidden
          className="absolute inset-0 transition-[filter] duration-(--duration-fast) group-hover:drop-shadow-[0_0_6px_var(--canvas-halo)]"
        >
          {isSketch ? (
            <SketchShape
              id={sketchId}
              shape="rectangle"
              width={tile}
              height={tile}
              fill={palette.fill}
              stroke={palette.stroke}
              dashed={dashed}
            />
          ) : (
            <CleanShape shape="rectangle" fill={palette.fill} stroke={palette.stroke} dashed={dashed} />
          )}
        </div>
        <span
          aria-hidden
          className="relative flex [&_svg]:size-(--icon-size)"
          style={{ "--icon-size": `${Math.round(tile * 0.52)}px` } as CSSProperties}
        >
          {icon}
        </span>
        {status ? (
          <span
            role="img"
            aria-label={status.label}
            className={cn(
              "absolute -top-1 -right-1 size-2 rounded-full",
              STATUS_TONE_CLASSES[status.tone],
            )}
          />
        ) : null}
      </div>
      <div
        data-label-box=""
        className={cn(
          "flex min-h-0 w-full flex-1 flex-col items-center px-1 pt-1",
          TEXT_SIZE_CLASSES[textSize] ?? TEXT_SIZE_CLASSES[DEFAULT_NODE_TEXT_SIZE],
        )}
      >
        <div data-label-slot="" className="relative min-h-0 w-full min-w-0 shrink">
          {children}
        </div>
        {subtitle ? (
          <p className="w-full shrink-0 truncate font-mono text-[11px] leading-4 opacity-75">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  )
}

interface ShapePaintProps {
  shape: NodeShape
  fill: string
  stroke: string
  dashed: boolean
}

/** Crisp shapes: CSS borders, or a stretched SVG outline. */
function CleanShape({ shape, fill, stroke, dashed }: ShapePaintProps) {
  const cssShape = CSS_SHAPE_CLASSES[shape]
  if (cssShape) {
    return (
      <div
        className={cn(
          "absolute inset-0 border-[1.5px]",
          dashed && "border-dashed",
          cssShape,
        )}
        style={{ backgroundColor: fill, borderColor: stroke }}
      />
    )
  }
  const path = SVG_SHAPE_PATHS[shape]
  const detail = SVG_SHAPE_DETAILS[shape]
  const strokeStyle: CSSProperties = {
    stroke,
    strokeWidth: STROKE_WIDTH,
    ...(dashed && { strokeDasharray: DASH_ARRAY }),
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
    >
      {path ? (
        <path
          d={path}
          style={{ ...strokeStyle, fill }}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      {detail ? (
        <path
          d={detail}
          style={{ ...strokeStyle, fill: "none" }}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  )
}

/** Hand-drawn shapes: rough.js paths, seeded by the node ID and memoized. */
function SketchShape({
  id,
  shape,
  width,
  height,
  fill,
  stroke,
  dashed,
}: ShapePaintProps & { id: string; width: number; height: number }) {
  const paths = useMemo(
    () => sketchShapePaths(id, shape, width, height),
    [id, shape, width, height],
  )
  return (
    <svg
      width={width}
      height={height}
      className="absolute inset-0 size-full overflow-visible"
    >
      {paths.fill ? <path d={paths.fill} style={{ fill, stroke: "none" }} /> : null}
      <path
        d={paths.stroke}
        style={{
          fill: "none",
          stroke,
          strokeWidth: STROKE_WIDTH,
          ...(dashed && { strokeDasharray: DASH_ARRAY }),
        }}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
