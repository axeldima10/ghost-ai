import type { ReactNode } from "react"

import { edgeArrowheadsOf, edgeStrokeOf, STROKE_DASHARRAY } from "@/lib/edge-style"
import type { ArrowHead, EdgeFlow, EdgeRouting, EdgeStroke } from "@/types/canvas"

/**
 * Icons of the properties panel's connection options (spec 39): each draws
 * the line style it picks, in `currentColor`, on a 24×16 box: flows with
 * their stroke and heads, routings with their path, strokes, and each
 * arrowhead at the start or end of a short line.
 */

const LINE = "M3 8 H21"

/** Dash patterns scaled down for a 24px icon. */
const ICON_DASH: Record<EdgeStroke, string | undefined> = {
  solid: STROKE_DASHARRAY.solid,
  dashed: "3.5 2.5",
  dotted: "0.5 2.5",
}

function IconBox({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-6 shrink-0"
    >
      {children}
    </svg>
  )
}

/** A head drawn at the right end (x = 21) of the line. */
function Head({ head }: { head: ArrowHead }) {
  if (head === "arrow") return <polyline points="16.5,4.5 21,8 16.5,11.5" />
  if (head === "triangle") {
    return <polygon points="15.5,4.5 21,8 15.5,11.5" fill="currentColor" />
  }
  if (head === "dot") return <circle cx={18.5} cy={8} r={2.5} fill="currentColor" />
  if (head === "bar") return <line x1={21} y1={3.5} x2={21} y2={12.5} />
  return null
}

/** The same head at the left end, mirrored. */
function StartHead({ head }: { head: ArrowHead }) {
  return (
    <g transform="translate(24 0) scale(-1 1)">
      <Head head={head} />
    </g>
  )
}

/** A flow drawn with the stroke and heads it gives an edge (`lib/edge-style`). */
export function FlowIcon({ flow }: { flow: EdgeFlow }) {
  const heads = edgeArrowheadsOf({ flow })
  return (
    <IconBox>
      <path d={LINE} strokeDasharray={ICON_DASH[edgeStrokeOf({ flow })]} />
      {flow === "stream" ? (
        // A chevron along the line: something keeps flowing.
        <polyline points="9,5.5 11.5,8 9,10.5" />
      ) : null}
      <StartHead head={heads.start} />
      <Head head={heads.end} />
    </IconBox>
  )
}

const ROUTING_PATHS: Record<EdgeRouting, string> = {
  elbow: "M3 13 H12 V3 H21",
  curved: "M3 13 C13 13 11 3 21 3",
  straight: "M3 13 L21 3",
}

export function RoutingIcon({ routing }: { routing: EdgeRouting }) {
  return (
    <IconBox>
      <path d={ROUTING_PATHS[routing]} />
    </IconBox>
  )
}

export function StrokeIcon({ stroke }: { stroke: EdgeStroke }) {
  return (
    <IconBox>
      <path d={LINE} strokeDasharray={ICON_DASH[stroke]} />
    </IconBox>
  )
}

export function ArrowHeadIcon({ head, end }: { head: ArrowHead; end: "start" | "end" }) {
  return (
    <IconBox>
      <path d={LINE} />
      {end === "start" ? <StartHead head={head} /> : <Head head={head} />}
    </IconBox>
  )
}
