import type { CSSProperties, ReactNode, Ref } from "react"

import { previewIcon } from "@/components/editor/preview-icon"
import {
  previewLayout,
  TemplatePreview,
  type PreviewGeometry,
  type PreviewViewport,
} from "@/components/editor/template-preview"
import { cardObstacles, placeHopCard, type HopCardPlacement } from "@/components/landing/hop-card-placement"
import { isComponentNode, isNoteNode } from "@/lib/canvas-nodes"
import { cn } from "@/lib/utils"
import type { CanvasSnapshot } from "@/types/canvas"

/** Taller than the drawing needs: the room above and below holds the explanation card. */
export const VIEWPORT: PreviewViewport = { width: 320, height: 236, padding: 9 }

/** Sizes in SVG units: about twice as many pixels on a large screen. */
const LABEL_SIZE = 5.2
const PACKET_RADIUS = 2.4
const HALO = 2.5

/** The connection a request is on, and the way it travels. */
export interface DemoHop {
  edgeId: string
  source: string
  target: string
  /** Travels from the connection's target to its source (a response). */
  reversed: boolean
}

/** The diagram as the example draws it: notes would be blank cards here. */
export function shownDiagram(diagram: CanvasSnapshot): CanvasSnapshot {
  return { ...diagram, nodes: diagram.nodes.filter((node) => !isNoteNode(node)) }
}

/**
 * Where the explanation card goes for a hop (spec 52a), given its size in
 * viewport units. Pure, so the server places the still's card too.
 */
export function placeDemoCard(
  shown: CanvasSnapshot,
  hop: DemoHop,
  card: { width: number; height: number },
): HopCardPlacement {
  const layout = previewLayout(shown, VIEWPORT)
  const boxOf = (id: string) => {
    const node = shown.nodes.find((item) => item.id === id)
    const box = layout.boxes.get(id)
    if (!node || !box) return { x: 0, y: 0, width: 0, height: 0 }
    const label = isComponentNode(node) ? node.data.label : ""
    return cardObstacles(layout.inViewport(box), label, LABEL_SIZE)
  }
  const others = shown.nodes
    .filter((node) => isComponentNode(node) && node.id !== hop.source && node.id !== hop.target)
    .map((node) => boxOf(node.id))
  return placeHopCard({
    target: boxOf(hop.target),
    source: boxOf(hop.source),
    others,
    card,
    viewport: VIEWPORT,
  })
}

/**
 * The home page's example diagram: a template preview with icons and, from
 * `sm` up, the component names (on a phone the caption names them). With a
 * `hop`, its connection and both its ends are lit, and `packetRef` gives the
 * dot to move along it. Notes are left out: they would be blank cards here.
 * No state and no hooks, so the server draws it too.
 */
export function DemoDiagram({
  diagram,
  label,
  hop,
  packetRef,
  packetKey,
  viewport = VIEWPORT,
  sceneStepOf,
  overlay,
  labelScale = 1,
  className = "aspect-[320/236] rounded-2xl",
}: {
  diagram: CanvasSnapshot
  label: string
  hop?: DemoHop
  packetRef?: Ref<SVGCircleElement>
  /** Changes with the hop, so a new dot starts at the beginning. */
  packetKey?: string
  /** Another drawing area (the hero's, spec 52b); set its ratio in `className`. */
  viewport?: PreviewViewport
  /** Builds the picture step by step (spec 52b): see `TemplatePreview`. */
  sceneStepOf?: (nodeId: string) => number
  /** More drawing above the connections (the hero's travelling request). */
  overlay?: (geometry: PreviewGeometry) => ReactNode
  /** Smaller names where the picture is drawn larger (the hero). */
  labelScale?: number
  className?: string
}) {
  const shown = shownDiagram(diagram)
  return (
    <TemplatePreview
      diagram={shown}
      label={label}
      renderIcon={previewIcon}
      viewport={viewport}
      sceneStepOf={sceneStepOf}
      className={cn("border-none bg-transparent", className)}
      renderOverlay={(geometry) => {
        const { scale, boxOf, lineOf } = geometry
        const line = hop && lineOf(hop.edgeId)
        const start = line && (hop.reversed ? line.to : line.from)
        return (
          <>
            {hop &&
              [hop.source, hop.target].map((id) => {
                const box = boxOf(id)
                if (!box) return null
                const gap = HALO / scale
                return (
                  <rect
                    key={id}
                    x={box.x - gap}
                    y={box.y - gap}
                    width={box.width + gap * 2}
                    height={box.height + gap * 2}
                    rx={box.width * 0.2 + gap}
                    className="fill-accent-dim stroke-brand"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            {line && (
              <line
                x1={line.from.x}
                y1={line.from.y}
                x2={line.to.x}
                y2={line.to.y}
                className="stroke-brand"
                strokeWidth={2.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {shown.nodes.filter(isComponentNode).map((node) => {
              const labelSize = LABEL_SIZE * labelScale
              const box = boxOf(node.id)
              if (!box) return null
              return (
                <text
                  key={node.id}
                  className={cn("fill-copy-primary stroke-surface max-sm:hidden", sceneStepOf && "scene-fade")}
                  style={sceneStepOf ? ({ "--step": sceneStepOf(node.id) } as CSSProperties) : undefined}
                  x={box.x + box.width / 2}
                  y={box.y + box.height + (labelSize * 1.45) / scale}
                  textAnchor="middle"
                  fontSize={labelSize / scale}
                  fontWeight={500}
                  paintOrder="stroke"
                  strokeWidth={1.6 / scale}
                  strokeLinejoin="round"
                >
                  {node.data.label}
                </text>
              )
            })}
            {start && packetRef && (
              <circle
                key={packetKey}
                ref={packetRef}
                cx={start.x}
                cy={start.y}
                r={PACKET_RADIUS / scale}
                className="fill-brand stroke-page"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
                data-x1={line.from.x}
                data-y1={line.from.y}
                data-x2={line.to.x}
                data-y2={line.to.y}
              />
            )}
            {overlay?.(geometry)}
          </>
        )
      }}
    />
  )
}
