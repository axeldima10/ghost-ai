import type { CSSProperties } from "react"

import { getTranslations } from "next-intl/server"

/** Order in which parts appear; each step is 600ms (`.story-*` in globals.css). */
const step = (index: number) => ({ "--step": index }) as CSSProperties

interface DiagramNodeProps {
  x: number
  y: number
  width: number
  label: string
  index: number
  /** The AI-highlighted node: accent outline. */
  isAccent?: boolean
}

const NODE_HEIGHT = 34

function DiagramNode({ x, y, width, label, index, isAccent }: DiagramNodeProps) {
  return (
    <g className="story-node" style={step(index)}>
      <rect
        x={x}
        y={y}
        width={width}
        height={NODE_HEIGHT}
        rx={10}
        className={isAccent ? "fill-accent-dim stroke-brand" : "fill-elevated stroke-surface-border-subtle"}
        strokeWidth={1.25}
      />
      <text
        x={x + width / 2}
        y={y + NODE_HEIGHT / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className={isAccent ? "fill-brand-ink" : "fill-copy-secondary"}
        fontSize={12}
        fontWeight={500}
      >
        {label}
      </text>
    </g>
  )
}

function DiagramEdge({ d, index }: { d: string; index: number }) {
  return (
    <path
      d={d}
      pathLength={1}
      className="story-edge stroke-copy-muted"
      style={step(index)}
      fill="none"
      strokeWidth={1.25}
      strokeLinecap="round"
    />
  )
}

/**
 * The auth panel's little product story: a few components appear and
 * connect one after another, on a loop (pure SVG and CSS). With reduced
 * motion the finished diagram is shown, still.
 */
export async function StoryDiagram() {
  const t = await getTranslations("auth.diagram")

  return (
    <svg
      viewBox="0 0 320 150"
      role="img"
      aria-label={t("label")}
      className="w-full max-w-sm overflow-visible"
    >
      <DiagramNode x={8} y={58} width={76} label={t("client")} index={0} />
      <DiagramEdge d="M84 75 H124" index={1} />
      <DiagramNode x={124} y={58} width={72} label={t("api")} index={2} isAccent />
      <DiagramEdge d="M196 70 C214 70 214 30 232 30" index={3} />
      <DiagramNode x={232} y={13} width={80} label={t("cache")} index={4} />
      <DiagramEdge d="M196 80 C214 80 214 120 232 120" index={5} />
      <DiagramNode x={232} y={103} width={80} label={t("database")} index={6} />
    </svg>
  )
}
