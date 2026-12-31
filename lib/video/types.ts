import type { SketchPaths } from "@/lib/sketch-paths"
import type { StoryKind, StoryStep, StoryTimeline } from "@/lib/story"
import type { SafeArea, VideoFormat, VideoPresetId } from "@/lib/video/formats"
import type { EndTexts, InterludeTexts, StepTexts, TitleTexts } from "@/lib/video/texts"
import type { ArrowHead, ComponentKind, NodeColor, NoteTone } from "@/types/canvas"

/**
 * The scene model of the vector videos (spec 49): plain data, no DOM and no
 * React, so it can be checked offline and sent to the export worker.
 */

export interface Point {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export const VIDEO_THEMES = ["light", "dark", "sketch"] as const
export type VideoTheme = (typeof VIDEO_THEMES)[number]

export interface PaletteColors {
  fill: string
  stroke: string
  text: string
}

/** The theme's tokens, resolved to colors a canvas understands. */
export interface VideoColors {
  dark: boolean
  base: string
  elevated: string
  subtle: string
  border: string
  primary: string
  secondary: string
  muted: string
  accent: string
  accentInk: string
  accentOn: string
  success: string
  warning: string
  error: string
  edge: string
  logoBadge: string
  nodes: Record<NodeColor, PaletteColors>
  notes: Record<NoteTone, PaletteColors>
}

/** How a component is drawn: most are cards, some keep a silhouette. */
export type Silhouette = "card" | "cylinder" | "queue" | "circle" | "diamond" | "pill" | "hexagon"

export interface SceneNode {
  id: string
  kind: ComponentKind | null
  tech: string | null
  label: string
  /** The technology's name, else the component's description. */
  subtitle: string | null
  color: NodeColor
  /** Everything drawn for it (an avatar's name included), in world units. */
  box: Box
  /** The outline itself, which connections meet. */
  outline: Box
  silhouette: Silhouette
  /** The icon above the name instead of on its left. */
  stacked: boolean
  zone: string | null
  sketch: SketchPaths | null
}

export interface SceneZone {
  id: string
  label: string
  color: NodeColor
  box: Box
  /** A network boundary. */
  dashed: boolean
  sketch: SketchPaths | null
}

/** A note, or free text (`tone` null). */
export interface SceneNote {
  id: string
  text: string
  tone: NoteTone | null
  toneLabel: string
  box: Box
  sketch: SketchPaths | null
}

export interface SceneEdge {
  id: string
  source: string
  target: string
  /** The route, from source to target, corners rounded. */
  points: Point[]
  /** The strokes drawn: the route itself, or two hand-drawn ones (Sketch). */
  strokes: Point[][]
  dash: number[] | null
  heads: { start: ArrowHead; end: ArrowHead }
  /** The protocol pill, centered where spec 38a puts it. */
  label: { text: string; x: number; y: number; width: number; height: number } | null
}

export interface VideoScene {
  kind: StoryKind
  preset: VideoPresetId
  format: VideoFormat
  theme: VideoTheme
  colors: VideoColors
  /** In design units (1/1080 of the short side). */
  frame: { width: number; height: number }
  safe: SafeArea
  speed: number
  /** The kept steps only. */
  steps: StoryStep[]
  timeline: StoryTimeline
  /** World units: canvas units × `WORLD_SCALE`. Zones outer first. */
  zones: SceneZone[]
  nodes: SceneNode[]
  notes: SceneNote[]
  edges: SceneEdge[]
  texts: {
    brand: string
    header: string
    chapters: string[]
    title: TitleTexts
    /** One per interlude of the timeline. */
    interludes: InterludeTexts[]
    /** One per kept step. */
    steps: StepTexts[]
    end: EndTexts
  }
}

/** The key of a component's icon among the scene's rasterized icons. */
export function iconKeyOf(node: Pick<SceneNode, "kind" | "tech" | "color">): string | null {
  return node.kind ? `${node.kind}|${node.tech ?? ""}|${node.color}` : null
}

/** A resolved color (`#rrggbb`, `#rrggbbaa`, `rgb(…)`) with its opacity multiplied. */
export function fade(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color)
  if (hex) {
    const value = Number.parseInt(hex[1], 16)
    const own = hex[2] ? Number.parseInt(hex[2], 16) / 255 : 1
    return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${own * alpha})`
  }
  const parts = /^rgba?\(([^)]+)\)$/.exec(color)?.[1].split(/[\s,/]+/).filter(Boolean)
  if (!parts || parts.length < 3) throw new Error(`Unexpected color ${color}`)
  return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${Number(parts[3] ?? 1) * alpha})`
}
