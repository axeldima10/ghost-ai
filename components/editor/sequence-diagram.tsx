"use client"

import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import type { LldCanvas } from "@/lib/lld/canvas"
import type { DesignFlow } from "@/lib/lld/schema"
import { cn } from "@/lib/utils"

// A flow drawn as a sequence diagram (spec 53), in our own SVG: a lifeline
// per component (its icon and name on top), numbered arrows with the message
// in mono, responses dashed, and steps with no connection on the canvas
// dashed in the warning tint. Clicking a step (or Enter on it) selects its
// connection on the canvas.

const COLUMN = 148
const HEADER = 52
const ROW = 46
const PAD = 16

interface Row {
  step: number
  from: number
  to: number
  text: string
  kind: "message" | "response"
  edgeId: string | null
  connected: boolean
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function SequenceDiagram({
  flow,
  canvas,
  onSelectConnection,
}: {
  flow: DesignFlow
  canvas: LldCanvas | null
  onSelectConnection: (edgeId: string) => void
}) {
  const t = useTranslations("designs.flows")

  const participants: string[] = []
  for (const step of flow.steps) {
    if (!participants.includes(step.from)) participants.push(step.from)
    if (!participants.includes(step.to)) participants.push(step.to)
  }
  const nameOf = (id: string) => canvas?.components.get(id)?.name ?? t("removedComponent")
  const rows: Row[] = []
  flow.steps.forEach((step, index) => {
    const from = participants.indexOf(step.from)
    const to = participants.indexOf(step.to)
    const connected = step.edgeId !== null
    rows.push({ step: index + 1, from, to, text: step.message, kind: "message", edgeId: step.edgeId, connected })
    if (step.response?.trim()) {
      rows.push({ step: index + 1, from: to, to: from, text: step.response, kind: "response", edgeId: step.edgeId, connected })
    }
  })

  const width = Math.max(participants.length, 1) * COLUMN
  const height = HEADER + rows.length * ROW + PAD
  const xOf = (column: number) => column * COLUMN + COLUMN / 2
  const maxChars = Math.max(14, Math.floor(COLUMN / 7.2))

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-medium text-copy-primary">{flow.name}</figcaption>
      <div className="scrollbar-thin overflow-x-auto rounded-xl border border-surface-border bg-elevated/60">
        <div className="relative" style={{ width, height }}>
          {participants.map((id, column) => {
            const component = canvas?.components.get(id)
            return (
              <div
                key={id}
                className="absolute top-2 flex flex-col items-center gap-1 px-1 text-center"
                style={{ left: column * COLUMN, width: COLUMN }}
              >
                <span className="flex size-6 items-center justify-center rounded-lg bg-subtle">
                  {component?.kind ? (
                    <ComponentIcon kind={component.kind} tech={component.tech} className="size-3.5" />
                  ) : (
                    <span aria-hidden className="size-2 rounded-full bg-copy-faint" />
                  )}
                </span>
                <span className="w-full truncate text-[11px] font-medium text-copy-secondary">{nameOf(id)}</span>
              </div>
            )
          })}
          <svg
            width={width}
            height={height}
            className="absolute inset-0"
            role="list"
            aria-label={t("diagramLabel", { name: flow.name, count: flow.steps.length })}
          >
            <defs>
              <marker id={`seq-arrow-${flow.key}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" className="fill-copy-secondary" />
              </marker>
              <marker id={`seq-arrow-warn-${flow.key}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" className="fill-warning" />
              </marker>
            </defs>
            {participants.map((id, column) => (
              <line
                key={id}
                x1={xOf(column)}
                x2={xOf(column)}
                y1={HEADER}
                y2={height - PAD / 2}
                className="stroke-surface-border"
                strokeDasharray="3 4"
              />
            ))}
            {rows.map((row, index) => {
              const y = HEADER + index * ROW + ROW / 2 + 6
              const x1 = xOf(row.from)
              const x2 = xOf(row.to)
              const self = row.from === row.to
              const warn = !row.connected
              const dashed = row.kind === "response" || warn
              const marker = `url(#${warn ? "seq-arrow-warn-" : "seq-arrow-"}${flow.key})`
              const labelX = self ? x1 + 30 : (x1 + x2) / 2
              const label =
                row.kind === "response"
                  ? t("responseLabel", { step: row.step, text: row.text })
                  : t("stepLabel", {
                      step: row.step,
                      from: nameOf(flow.steps[row.step - 1].from),
                      to: nameOf(flow.steps[row.step - 1].to),
                      text: row.text,
                    }) + (warn ? ` (${t("noConnection")})` : "")
              const canSelect = row.edgeId !== null
              return (
                <g
                  key={index}
                  role="listitem"
                  tabIndex={canSelect ? 0 : -1}
                  aria-label={label}
                  className={cn("group outline-none", canSelect && "cursor-pointer")}
                  onClick={() => row.edgeId && onSelectConnection(row.edgeId)}
                  onKeyDown={(event) => {
                    if ((event.key === "Enter" || event.key === " ") && row.edgeId) {
                      event.preventDefault()
                      onSelectConnection(row.edgeId)
                    }
                  }}
                >
                  <title>{label}</title>
                  <rect
                    x={0}
                    y={y - ROW / 2 - 2}
                    width={width}
                    height={ROW}
                    className="fill-transparent group-hover:fill-subtle/60 group-focus-visible:fill-accent-dim"
                  />
                  {self ? (
                    <path
                      d={`M${x1},${y - 6} h24 v12 h-22`}
                      fill="none"
                      strokeWidth={1.5}
                      strokeDasharray={dashed ? "5 4" : undefined}
                      markerEnd={marker}
                      className={warn ? "stroke-warning" : "stroke-copy-secondary"}
                    />
                  ) : (
                    <line
                      x1={x1}
                      x2={x2 + (x2 > x1 ? -2 : 2)}
                      y1={y}
                      y2={y}
                      strokeWidth={1.5}
                      strokeDasharray={dashed ? "5 4" : undefined}
                      markerEnd={marker}
                      className={warn ? "stroke-warning" : "stroke-copy-secondary"}
                    />
                  )}
                  {row.kind === "message" ? (
                    <g>
                      <circle cx={x1} cy={y} r={8} className={warn ? "fill-warning-soft stroke-warning" : "fill-elevated stroke-copy-muted"} />
                      <text x={x1} y={y + 3.5} textAnchor="middle" className="fill-copy-primary text-[10px] font-semibold tabular-nums">
                        {row.step}
                      </text>
                    </g>
                  ) : null}
                  <text
                    x={labelX}
                    y={y - 8}
                    textAnchor={self ? "start" : "middle"}
                    className={cn(
                      "font-mono text-[11px]",
                      warn ? "fill-warning" : row.kind === "response" ? "fill-copy-muted" : "fill-copy-primary",
                    )}
                  >
                    {truncate(row.text, self ? maxChars : Math.max(maxChars, Math.floor(Math.abs(x2 - x1) / 6.6)))}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      </div>
    </figure>
  )
}
