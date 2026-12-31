"use client"

import { useCallback, useMemo, useRef } from "react"

import type { PreviewViewport } from "@/components/editor/template-preview"
import { DemoDiagram } from "@/components/landing/demo-diagram"
import { PlayOnView } from "@/components/landing/play-on-view"
import { isComponentNode } from "@/lib/canvas-nodes"
import type { CanvasSnapshot } from "@/types/canvas"

/** Wider than the example's: no room is needed for an explanation card. */
const HERO_VIEWPORT: PreviewViewport = { width: 320, height: 150, padding: 10 }

/** One scene step in `globals.css` (`.scene-node` and the others). */
const STEP_MS = 380
/** Time the request takes from one component to the next. */
const HOP_MS = 300
const PACKET_RADIUS = 2.6

/** A click on a short link: there and back (template node IDs). */
const ROUTE = ["browser", "loadBalancer", "redirectApi", "urlCache"] as const

/** The instantiated node whose template ID is `templateId`. */
function nodeIdOf(diagram: CanvasSnapshot, templateId: string): string | undefined {
  return diagram.nodes.find((node) => node.id.endsWith(`-${templateId}`))?.id
}

/**
 * Each component's step: how many connections away from the browser it is,
 * so the system grows from the visitor outward.
 */
function stepsFrom(diagram: CanvasSnapshot, startId: string | undefined): Map<string, number> {
  const steps = new Map<string, number>()
  if (!startId) return steps
  steps.set(startId, 0)
  const queue = [startId]
  while (queue.length > 0) {
    const id = queue.shift()!
    for (const edge of diagram.edges) {
      const next = edge.source === id ? edge.target : edge.target === id ? edge.source : undefined
      if (next && !steps.has(next)) {
        steps.set(next, steps.get(id)! + 1)
        queue.push(next)
      }
    }
  }
  return steps
}

/** Eases each hop in and out. */
function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

/**
 * The hero's picture (spec 52b): the URL shortener builds itself once, from
 * the browser outward, then one click travels to the cache and back, and
 * everything stays still. Without JavaScript or with reduced motion, the
 * finished diagram shows at once and no request travels.
 */
export function HeroScene({ diagram, label }: { diagram: CanvasSnapshot; label: string }) {
  const packetRef = useRef<SVGCircleElement>(null)

  const { stepOf, lastStep, route } = useMemo(() => {
    const steps = stepsFrom(diagram, nodeIdOf(diagram, "browser"))
    const componentSteps = diagram.nodes.filter(isComponentNode).map((node) => steps.get(node.id) ?? 0)
    const last = Math.max(0, ...componentSteps)
    const ids = ROUTE.map((id) => nodeIdOf(diagram, id)).filter((id): id is string => id !== undefined)
    return {
      stepOf: (id: string) => steps.get(id) ?? last,
      lastStep: last,
      // There and back: the response retraces the request.
      route: [...ids, ...ids.slice(0, -1).reverse()],
    }
  }, [diagram])

  const play = useCallback(() => {
    const packet = packetRef.current
    if (!packet || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const points: { x: number; y: number }[] = JSON.parse(packet.dataset.points ?? "[]")
    if (points.length < 2) return
    const total = (points.length - 1) * HOP_MS
    let started = 0
    const tick = (now: number) => {
      if (!started) started = now
      const elapsed = now - started
      const hop = Math.min(Math.floor(elapsed / HOP_MS), points.length - 2)
      const along = ease(Math.min((elapsed - hop * HOP_MS) / HOP_MS, 1))
      const from = points[hop]
      const to = points[hop + 1]
      packet.setAttribute("cx", String(from.x + (to.x - from.x) * along))
      packet.setAttribute("cy", String(from.y + (to.y - from.y) * along))
      if (elapsed < total) {
        requestAnimationFrame(tick)
      } else {
        packet.style.opacity = "0"
      }
    }
    // Once the whole system has appeared.
    window.setTimeout(() => {
      packet.style.opacity = "1"
      requestAnimationFrame(tick)
    }, (lastStep + 1.5) * STEP_MS)
  }, [lastStep])

  return (
    <PlayOnView scene onPlay={play}>
      <DemoDiagram
        diagram={diagram}
        label={label}
        viewport={HERO_VIEWPORT}
        sceneStepOf={stepOf}
        labelScale={0.72}
        className="aspect-[320/150] rounded-none"
        overlay={({ scale, boxOf }) => {
          const points = route
            .map((id) => boxOf(id))
            .filter((box) => box !== undefined)
            .map((box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 }))
          if (points.length < 2) return null
          return (
            <circle
              ref={packetRef}
              cx={points[0].x}
              cy={points[0].y}
              r={PACKET_RADIUS / scale}
              data-points={JSON.stringify(points)}
              className="fill-brand stroke-surface transition-opacity duration-(--duration-base)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              style={{ opacity: 0 }}
            />
          )
        }}
      />
    </PlayOnView>
  )
}
