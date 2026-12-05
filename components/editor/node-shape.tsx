import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { NodeShape } from "@/types/canvas"

/** Shapes drawn with CSS borders and radii. */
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
}

/** Extra strokes drawn over a filled SVG shape: the cylinder's top rim. */
export const SVG_SHAPE_DETAILS: Partial<Record<NodeShape, string>> = {
  cylinder: "M0 10 A50 10 0 0 0 100 10",
}

/**
 * Inner padding that keeps the label within the visible part of the shape.
 * Proportional insets use container units of the shape box (`cqw` = 1% of
 * its width, `cqh` = 1% of its height): CSS `%` padding is always relative
 * to width, which over-pads the vertical sides of short, wide nodes.
 */
const LABEL_INSET_CLASSES: Record<NodeShape, string> = {
  rectangle: "px-3",
  pill: "px-5",
  circle: "p-3",
  diamond: "px-[22cqw] py-[22cqh]",
  hexagon: "px-[18cqw] py-2",
  cylinder: "px-3 pt-[22cqh] pb-[12cqh]",
}

/** Selector of the padded box the label lives in; `NodeLabel` measures it. */
export const LABEL_BOX_SELECTOR = "[data-label-box]"

export interface NodeShapeViewProps {
  shape: NodeShape
  /** Fill color (a `NODE_COLORS` fill). */
  fill: string
  /** Label text color. */
  textColor: string
  selected?: boolean
  className?: string
  children?: ReactNode
}

/**
 * Draws a node shape filling its parent box, with `children` (the label)
 * centered inside. Border is subtle at rest and brand-colored when selected.
 */
export function NodeShapeView({
  shape,
  fill,
  textColor,
  selected = false,
  className,
  children,
}: NodeShapeViewProps) {
  const cssShape = CSS_SHAPE_CLASSES[shape]
  const svgPath = SVG_SHAPE_PATHS[shape]
  const svgDetail = SVG_SHAPE_DETAILS[shape]

  return (
    <div
      data-shape={shape}
      // A size container, so the label box's `cqw` / `cqh` insets resolve
      // against this box. The node always has an explicit width and height.
      className={cn(
        "relative size-full text-center text-sm @container-size",
        className,
      )}
      style={{ color: textColor }}
    >
      {cssShape ? (
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 border transition-colors",
            cssShape,
            selected ? "border-brand" : "border-surface-border-subtle",
          )}
          style={{ backgroundColor: fill }}
        />
      ) : null}
      {svgPath ? (
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={cn(
            "absolute inset-0 size-full overflow-visible transition-colors",
            selected ? "stroke-brand" : "stroke-surface-border-subtle",
          )}
        >
          <path
            d={svgPath}
            fill={fill}
            strokeWidth={1}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {svgDetail ? (
            <path
              d={svgDetail}
              fill="none"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
      ) : null}
      <div
        data-label-box=""
        className={cn(
          "absolute inset-0 flex items-center justify-center",
          LABEL_INSET_CLASSES[shape],
        )}
      >
        <div className="relative w-full min-w-0">{children}</div>
      </div>
    </div>
  )
}
