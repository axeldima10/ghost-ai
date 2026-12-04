import {
  SVG_SHAPE_DETAILS,
  SVG_SHAPE_PATHS,
} from "@/components/editor/node-shape"
import type { CanvasTemplate } from "@/components/editor/starter-templates"
import { NODE_COLORS, type CanvasNode } from "@/types/canvas"

/** Fixed preview viewport, in SVG units. */
const PREVIEW_WIDTH = 320
const PREVIEW_HEIGHT = 180
const PREVIEW_PADDING = 16

interface Box {
  x: number
  y: number
  width: number
  height: number
}

function boxOf(node: CanvasNode): Box {
  return {
    x: node.position.x,
    y: node.position.y,
    width: node.width ?? 0,
    height: node.height ?? 0,
  }
}

function centerOf(box: Box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Bounding box of all nodes; a unit box when there are none. */
function boundsOf(boxes: Box[]): Box {
  if (boxes.length === 0) return { x: 0, y: 0, width: 1, height: 1 }
  const minX = Math.min(...boxes.map((b) => b.x))
  const minY = Math.min(...boxes.map((b) => b.y))
  const maxX = Math.max(...boxes.map((b) => b.x + b.width))
  const maxY = Math.max(...boxes.map((b) => b.y + b.height))
  return {
    x: minX,
    y: minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  }
}

function textColorOf(fill: string): string {
  return NODE_COLORS.find((color) => color.fill === fill)?.text ?? fill
}

function PreviewNode({ node }: { node: CanvasNode }) {
  const { x, y, width, height } = boxOf(node)
  const { shape, color } = node.data
  const stroke = textColorOf(color)
  const common = {
    fill: color,
    stroke,
    strokeWidth: 1,
    vectorEffect: "non-scaling-stroke" as const,
  }

  switch (shape) {
    case "rectangle":
      return <rect x={x} y={y} width={width} height={height} rx={12} {...common} />
    case "pill":
      return (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={Math.min(width, height) / 2}
          {...common}
        />
      )
    case "circle":
      return (
        <ellipse
          cx={x + width / 2}
          cy={y + height / 2}
          rx={width / 2}
          ry={height / 2}
          {...common}
        />
      )
    default: {
      // Diamond, hexagon, cylinder: the node shape's own 100×100 outline,
      // stretched to the node's box.
      const path = SVG_SHAPE_PATHS[shape]
      const detail = SVG_SHAPE_DETAILS[shape]
      return (
        <svg
          x={x}
          y={y}
          width={width}
          height={height}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          overflow="visible"
        >
          {path ? <path d={path} strokeLinejoin="round" {...common} /> : null}
          {detail ? <path d={detail} {...common} fill="none" /> : null}
        </svg>
      )
    }
  }
}

/**
 * A static picture of a template: nodes drawn with their shape and color,
 * edges as straight lines between node centers, scaled to fit a fixed
 * viewport. No React Flow instance involved.
 */
export function TemplatePreview({ template }: { template: CanvasTemplate }) {
  const boxes = new Map(template.nodes.map((node) => [node.id, boxOf(node)]))
  const bounds = boundsOf([...boxes.values()])
  const scale = Math.min(
    (PREVIEW_WIDTH - PREVIEW_PADDING * 2) / bounds.width,
    (PREVIEW_HEIGHT - PREVIEW_PADDING * 2) / bounds.height,
  )
  const offsetX = (PREVIEW_WIDTH - bounds.width * scale) / 2 - bounds.x * scale
  const offsetY =
    (PREVIEW_HEIGHT - bounds.height * scale) / 2 - bounds.y * scale

  return (
    <svg
      viewBox={`0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}`}
      className="aspect-[16/9] w-full rounded-xl border border-surface-border bg-page"
      role="img"
      aria-label={`Preview of the ${template.name} template`}
    >
      <g transform={`translate(${offsetX} ${offsetY}) scale(${scale})`}>
        {template.edges.map((edge) => {
          const source = boxes.get(edge.source)
          const target = boxes.get(edge.target)
          if (!source || !target) return null
          const from = centerOf(source)
          const to = centerOf(target)
          return (
            <line
              key={edge.id}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className="stroke-copy-muted"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
        {template.nodes.map((node) => (
          <PreviewNode key={node.id} node={node} />
        ))}
      </g>
    </svg>
  )
}
