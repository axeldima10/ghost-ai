import { packetProgress, REPLICATION_LAG, STEP_PAUSE_MS, STEP_TRAVEL_MS, stepTravelMs } from "@/lib/flow-timing"
import { loopPeriodMs, TITLE_FADE_SECONDS, type StoryPacket, type StoryStep } from "@/lib/story"
import { countText, type DrawItem, type TextFont } from "@/lib/video/drawing"
import { onScreen, type Camera, type Overlay, type Tour, type VideoLayout } from "@/lib/video/layout"
import {
  fade,
  iconKeyOf,
  type Box,
  type Point,
  type SceneEdge,
  type SceneNode,
  type SceneNote,
  type SceneZone,
  type VideoScene,
} from "@/lib/video/types"

/**
 * Draws a video's frames (spec 49): everything is vector, in design units,
 * scaled once to the output size, so a 4K frame is sharp. The frame depends
 * only on the time asked for: no clock, no unseeded randomness. Runs in the
 * export worker (`OffscreenCanvas`) and in the preview (a normal canvas).
 */

export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type AnyCanvas = OffscreenCanvas | HTMLCanvasElement

export interface FontFamilies {
  sans: string
  mono: string
}

export interface RenderAssets {
  /** Rasterized component icons, by `iconKeyOf`. */
  icons: ReadonlyMap<string, CanvasImageSource>
  fonts: FontFamilies
}

/** Motion, in ms of real time unless said otherwise. */
const APPEAR_MS = 420
const ICON_DELAY_MS = 80
const ZONE_BORDER_MS = 300
const FOCUS_MS = 250
const OVERLAY_MS = 300
const OVERLAY_RISE = 10
const NODE_RISE = 12
const CAMERA_WAIT_MS = 200
const CAMERA_MS = { least: 600, most: 900 }
const TYPE_CHARS_PER_SECOND = 45
const TYPE_MOST_MS = 600
const COUNT_MS = 700
/** A new connection draws over this share of its travel time. */
export const DRAW_ON_SHARE = 0.35
const TRAIL_FRAMES = 6
const TRAIL_STEP_MS = 1000 / 60
const INTERLUDE_BLUR = 6
const END_SLIDE_MS = 900

/** Opacity of a component in the current step, reached before, or still to come. */
export const FOCUS = { current: 1, reached: 0.7, ahead: 0.25 }

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

export function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : t <= 0 ? 0 : 1 - 2 ** (-10 * t)
}

export function easeInOutCubic(t: number): number {
  const at = clamp01(t)
  return at < 0.5 ? 4 * at * at * at : 1 - (-2 * at + 2) ** 3 / 2
}

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

function mixCamera(from: Camera, to: Camera, t: number): Camera {
  if (t >= 1) return to
  if (t <= 0) return from
  return { scale: mix(from.scale, to.scale, t), x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) }
}

/** How long a camera move lasts: longer when it goes further. */
export function cameraMoveMs(from: Camera, to: Camera, frame: { width: number; height: number }): number {
  const center = (camera: Camera) => ({
    x: (frame.width / 2 - camera.x) / camera.scale,
    y: (frame.height / 2 - camera.y) / camera.scale,
  })
  const a = center(from)
  const b = center(to)
  const moved = (Math.hypot(b.x - a.x, b.y - a.y) * to.scale) / Math.min(frame.width, frame.height)
  const zoomed = Math.abs(Math.log(to.scale / from.scale))
  return mix(CAMERA_MS.least, CAMERA_MS.most, clamp01(moved + zoomed))
}

/** The camera at a moment of a step: still at first, then an eased move. */
export function cameraAt(from: Camera, to: Camera, ms: number, frame: { width: number; height: number }): Camera {
  if (from === to) return to
  return mixCamera(from, to, easeInOutCubic((ms - CAMERA_WAIT_MS) / cameraMoveMs(from, to, frame)))
}

/** On a tour, what appears is shown before the route starts (1× ms). */
export const TOUR_INTRO_MS = 1400
/** The camera reaches the next connection before the packet does (1× ms). */
const TOUR_MOVE_MS = 720

/** The camera of a lesson step's tour, `ms` of its time in: it follows the packet. */
export function tourCamera(first: Camera, { stops, stopMs }: Tour, ms: number): Camera {
  const passed = ms - TOUR_INTRO_MS
  if (passed < 0) return first
  const travel = stops.length * stopMs
  const lap = passed % (travel + STEP_PAUSE_MS)
  const last = stops[stops.length - 1]
  // The way back to the first stop takes the rest and the next start.
  if (lap >= travel) return mixCamera(last, stops[0], easeInOutCubic((lap - travel) / STEP_TRAVEL_MS))
  const stop = Math.floor(lap / stopMs)
  const at = lap - stop * stopMs
  if (stop > 0) return mixCamera(stops[stop - 1], stops[stop], easeInOutCubic(at / TOUR_MOVE_MS))
  return lap === passed
    ? mixCamera(first, stops[0], easeInOutCubic(at / TOUR_MOVE_MS))
    : mixCamera(last, stops[0], easeInOutCubic((at + STEP_PAUSE_MS) / STEP_TRAVEL_MS))
}

/**
 * A packet's place on its connection, `ms` of the step's time (1×) in; null
 * while a new connection is still being drawn.
 */
export function packetAt(packet: StoryPacket, ms: number, isNew: boolean): number | null {
  const drawing = isNew ? DRAW_ON_SHARE * STEP_TRAVEL_MS : 0
  if (ms < drawing) return null
  const at = ms < STEP_TRAVEL_MS ? ((ms - drawing) / (STEP_TRAVEL_MS - drawing)) * STEP_TRAVEL_MS : ms
  return packetProgress(packet, at)
}

interface Route {
  points: Point[]
  /** Length walked at each point. */
  lengths: number[]
}

function routeOf(points: Point[]): Route {
  const lengths = [0]
  for (let index = 1; index < points.length; index += 1) {
    lengths.push(lengths[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y))
  }
  return { points, lengths }
}

function lengthOf(route: Route): number {
  return route.lengths[route.lengths.length - 1]
}

function pointAt({ points, lengths }: Route, wanted: number): Point {
  let index = 1
  while (index < lengths.length - 1 && lengths[index] < wanted) index += 1
  const span = lengths[index] - lengths[index - 1]
  const t = span > 0 ? clamp01((wanted - lengths[index - 1]) / span) : 0
  return { x: mix(points[index - 1].x, points[index].x, t), y: mix(points[index - 1].y, points[index].y, t) }
}

/** The part of a route between two lengths. */
function sliceOf(route: Route, from: number, to: number): Point[] {
  const inside = route.points.filter((_, index) => route.lengths[index] > from && route.lengths[index] < to)
  return [pointAt(route, from), ...inside, pointAt(route, to)]
}

type Part =
  | { kind: "title"; start: number; end: number; overlays: Overlay[] }
  | { kind: "step"; start: number; end: number; overlays: Overlay[]; index: number }
  | { kind: "interlude"; start: number; end: number; overlays: Overlay[]; index: number; after: number }
  | { kind: "end"; start: number; end: number; overlays: Overlay[] }

/** What the diagram shows at a moment. */
interface DiagramState {
  camera: Camera
  /** The step shown; its elements' focus blends from `before`. */
  index: number
  /** Real ms into the step (Infinity once settled). */
  ms: number
  /** The step's own time (1× ms). */
  stepMs: number
  /** Outside the steps nothing is lit. */
  isLit: boolean
}

/** An element's opacity and how far it has appeared. */
interface Presence {
  /** Its faint outline before it is reached. */
  ghost: number
  alpha: number
  /** 0 to 1 while it appears, 1 after. */
  appear: number
}

export class VideoRenderer {
  private readonly parts: Part[]
  private readonly previousKeys: Set<string>[]
  private readonly shown: Set<string>[]
  private readonly fresh: Set<string>[]
  /** Elements in focus at each step; null when the step lights nothing. */
  private readonly focus: (Set<string> | null)[]
  private readonly routes: Map<string, { main: Route; strokes: Route[] }>
  private readonly unit: number
  private readonly paths = new Map<string, Path2D>()
  private readonly layers = new Map<string, AnyCanvas>()

  constructor(
    readonly scene: VideoScene,
    readonly layout: VideoLayout,
    private readonly assets: RenderAssets,
    readonly size: { width: number; height: number },
    private readonly createCanvas: (width: number, height: number) => AnyCanvas,
  ) {
    this.unit = size.width / scene.frame.width
    const { timeline, steps } = scene
    const parts: Part[] = [{ kind: "title", ...timeline.title, overlays: layout.title }]
    timeline.steps.forEach((span, index) => {
      const at = timeline.interludes.findIndex((interlude) => interlude.end === span.start)
      if (at >= 0 && index > 0) {
        const { start, end } = timeline.interludes[at]
        parts.push({ kind: "interlude", start, end, overlays: layout.interludes[at], index: at, after: index - 1 })
      }
      parts.push({ kind: "step", ...span, overlays: layout.steps[index], index })
    })
    parts.push({ kind: "end", ...timeline.end, overlays: layout.end })
    this.parts = parts
    this.previousKeys = parts.map(
      (_, index) => new Set(index > 0 ? parts[index - 1].overlays.map((overlay) => overlay.key) : []),
    )
    this.shown = steps.map((step) => new Set(step.shown))
    this.fresh = steps.map((step) => new Set(step.fresh))
    this.focus = steps.map((step) => this.focusOf(step))
    this.routes = new Map(
      scene.edges.map((edge) => [edge.id, { main: routeOf(edge.points), strokes: edge.strokes.map(routeOf) }]),
    )
  }

  get duration(): number {
    return this.scene.timeline.total
  }

  /**
   * Draws the frame at `seconds` from the start. What no longer moves is drawn
   * once, as a frame-sized layer: in 4K, text and shadows cost far more than a
   * copy.
   */
  draw(ctx: Context2D, seconds: number) {
    const found = this.parts.findIndex((part) => seconds < part.end)
    const at = found < 0 ? this.parts.length - 1 : found
    const part = this.parts[at]
    const ms = (seconds - part.start) * 1000
    ctx.setTransform(this.unit, 0, 0, this.unit, 0, 0)
    ctx.globalAlpha = 1
    if (part.kind === "title") this.whole(ctx, this.titleCard())
    else if (part.kind === "step") this.step(ctx, part, at, ms)
    else if (part.kind === "interlude") this.interlude(ctx, part, at, ms)
    else this.end(ctx, part, at, ms)
    // The title dissolves into the first step.
    const dissolve = ms / 1000 / TITLE_FADE_SECONDS
    if (at === 1 && dissolve < 1) {
      ctx.globalAlpha = 1 - easeInOutCubic(dissolve)
      this.whole(ctx, this.titleCard())
    }
    ctx.globalAlpha = 0.4
    this.items(ctx, this.layout.mark, 1, 0)
    ctx.globalAlpha = 1
  }

  // Parts of the video.

  private step(ctx: Context2D, part: Extract<Part, { kind: "step" }>, at: number, ms: number) {
    const { scene, layout } = this
    const step = scene.steps[part.index]
    const stepMs = ms * scene.speed
    const tour = layout.tours[part.index]
    const to = this.restingCamera(part.index, stepMs)
    const from = part.index > 0 ? this.restingCamera(part.index - 1) : to
    const isFirst = part.index === 0
    const zoom = isFirst ? mix(1.04, 1, easeInOutCubic(ms / 1000 / TITLE_FADE_SECONDS)) : 1
    const camera = this.zoomed(part.index > 0 ? cameraAt(from, to, ms, scene.frame) : to, zoom)
    const settledAt = Math.max(
      CAMERA_WAIT_MS + cameraMoveMs(from, to, scene.frame),
      APPEAR_MS + ICON_DELAY_MS,
      (DRAW_ON_SHARE * STEP_TRAVEL_MS) / scene.speed,
      TITLE_FADE_SECONDS * 1000,
    )
    const isSettled = ms >= settledAt && !tour
    if (isSettled) {
      // Nothing but the packets moves any more: the diagram is drawn once.
      const still = this.layer(`step:${part.index}`, (layer) => {
        this.whole(layer, this.backdrop())
        this.diagram(layer, { camera: to, index: part.index, ms: Infinity, stepMs: Infinity, isLit: true })
      })
      this.whole(ctx, still)
    } else {
      this.whole(ctx, this.backdrop())
      this.diagram(ctx, { camera, index: part.index, ms, stepMs, isLit: true })
    }
    // The blurred diagram of the chapter card clears.
    const before = this.parts[at - 1]
    if (before?.kind === "interlude" && ms < OVERLAY_MS) {
      ctx.globalAlpha = 1 - ms / OVERLAY_MS
      this.whole(ctx, this.blurred(before.after))
      ctx.globalAlpha = 1
    }
    this.packets(ctx, step, part.index, tour ? stepMs - TOUR_INTRO_MS : stepMs, isSettled ? to : camera, tour !== null)
    this.cards(ctx, part, at, ms)
    this.progress(ctx, part.index, Math.min(stepMs / step.durationMs, 1))
  }

  private interlude(ctx: Context2D, part: Extract<Part, { kind: "interlude" }>, at: number, ms: number) {
    if (ms < OVERLAY_MS) {
      this.whole(ctx, this.backdrop())
      this.diagram(ctx, this.settled(part.after))
      ctx.globalAlpha = easeInOutCubic(ms / OVERLAY_MS)
    }
    this.whole(ctx, this.blurred(part.after))
    ctx.globalAlpha = 1
    this.cards(ctx, part, at, ms)
  }

  private end(ctx: Context2D, part: Extract<Part, { kind: "end" }>, at: number, ms: number) {
    const { layout, scene } = this
    const last = scene.steps.length - 1
    const cardMs = ms - END_SLIDE_MS * 0.45
    const drawAt = (target: Context2D, slide: number, own: number) => {
      const camera = mixCamera(this.restingCamera(last), layout.endCamera, slide)
      this.whole(target, this.backdrop())
      this.diagram(target, { ...this.settled(last), camera }, 1 - slide)
      this.overlays(target, part, at, own)
    }
    if (ms >= END_SLIDE_MS && cardMs >= this.overlaysSettledAt(part.overlays)) {
      this.whole(ctx, this.layer("end", (layer) => drawAt(layer, 1, Infinity)))
    } else {
      drawAt(ctx, easeInOutCubic(ms / END_SLIDE_MS), cardMs)
    }
  }

  private titleCard(): AnyCanvas {
    return this.layer("title", (layer) => {
      this.whole(layer, this.backdrop())
      this.overlays(layer, this.parts[0], 0, Infinity)
    })
  }

  private settled(index: number): DiagramState {
    return { camera: this.restingCamera(index), index, ms: Infinity, stepMs: Infinity, isLit: false }
  }

  /** A step's camera once there; on a tour, where it is at `stepMs` (its end by default). */
  private restingCamera(index: number, stepMs = this.scene.steps[index].durationMs): Camera {
    const tour = this.layout.tours[index]
    const camera = this.layout.cameras[index]
    return tour ? tourCamera(camera, tour, stepMs) : camera
  }

  /** The camera zoomed around the middle of the diagram's area. */
  private zoomed(camera: Camera, zoom: number): Camera {
    if (zoom === 1) return camera
    const { area } = this.layout
    const x = area.x + area.width / 2
    const y = area.y + area.height / 2
    return { scale: camera.scale * zoom, x: x + (camera.x - x) * zoom, y: y + (camera.y - y) * zoom }
  }

  // The diagram.

  /** What a step puts in focus: its hop, or a lesson step's additions and route. */
  private focusOf(step: StoryStep): Set<string> | null {
    const ids = new Set(step.loop ? step.fresh : step.lit)
    const active = new Set(step.active.map((packet) => packet.edgeId))
    for (const edge of this.scene.edges) {
      if (!active.has(edge.id)) continue
      ids.add(edge.source)
      ids.add(edge.target)
    }
    const items = [...this.scene.nodes, ...this.scene.notes]
    return items.some((item) => ids.has(item.id)) ? ids : null
  }

  /** An element's opacity once step `index` has settled. */
  private levelAt(id: string, index: number, isLit = true): number {
    if (!this.shown[index]?.has(id)) return 0
    const focus = this.focus[index]
    return !isLit || !focus || focus.has(id) ? FOCUS.current : FOCUS.reached
  }

  private presence(id: string, { index, ms, isLit }: DiagramState): Presence {
    // A lesson builds up from nothing; a request path shows where it goes.
    const ahead = this.scene.kind === "lesson" ? 0 : FOCUS.ahead
    const level = this.levelAt(id, index, isLit)
    if (level === 0) return { ghost: ahead, alpha: 0, appear: 1 }
    if (this.fresh[index].has(id) && ms < APPEAR_MS + ICON_DELAY_MS) {
      const appear = ms / APPEAR_MS
      return { ghost: ahead * (1 - easeOutExpo(appear)), alpha: level * easeOutExpo(appear), appear }
    }
    const before = index > 0 && !this.fresh[index].has(id) ? this.levelAt(id, index - 1) : level
    return { ghost: 0, alpha: mix(before, level, clamp01(ms / FOCUS_MS)), appear: 1 }
  }

  /** `edges`: how much of the area's soft edges is drawn (0 at the end card). */
  private diagram(ctx: Context2D, state: DiagramState, edges = 1) {
    const { scene } = this
    const { camera, index } = state
    const isSeen = (box: Box) => {
      const { x, y, width, height } = onScreen(box, camera)
      return x < scene.frame.width + 40 && y < scene.frame.height + 40 && x + width > -40 && y + height > -40
    }
    ctx.save()
    ctx.transform(camera.scale, 0, 0, camera.scale, camera.x, camera.y)
    for (const zone of scene.zones) if (isSeen(zone.box)) this.zone(ctx, zone, state)
    const active = new Set(state.isLit ? scene.steps[index].active.map((packet) => packet.edgeId) : [])
    for (const edge of scene.edges) if (!active.has(edge.id)) this.edge(ctx, edge, state, false)
    for (const edge of scene.edges) if (active.has(edge.id)) this.edge(ctx, edge, state, true)
    for (const note of scene.notes) if (isSeen(note.box)) this.note(ctx, note, state)
    for (const node of scene.nodes) if (isSeen(node.box)) this.node(ctx, node, state)
    for (const edge of scene.edges) this.edgeLabel(ctx, edge, state, active.has(edge.id))
    ctx.restore()
    if (edges > 0) {
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * edges
      this.whole(ctx, this.softEdges())
      ctx.globalAlpha = alpha
    }
  }

  private zone(ctx: Context2D, zone: SceneZone, state: DiagramState) {
    const { colors } = this.scene
    const palette = colors.nodes[zone.color]
    const { box } = zone
    const isShown = this.shown[state.index].has(zone.id)
    const isNew = this.fresh[state.index].has(zone.id)
    const base = isShown ? 1 : this.scene.kind === "lesson" ? 0 : FOCUS.ahead
    if (base === 0) return
    // A new zone draws its border first, then its tint.
    const border = isNew ? easeOutExpo(state.ms / ZONE_BORDER_MS) : 1
    const tint = isNew ? clamp01((state.ms - ZONE_BORDER_MS) / FOCUS_MS) : 1
    ctx.save()
    ctx.translate(box.x, box.y)
    ctx.beginPath()
    ctx.roundRect(0, 0, box.width, box.height, 22)
    ctx.globalAlpha = base * tint
    ctx.fillStyle = fade(palette.stroke, 0.05)
    ctx.fill()
    ctx.globalAlpha = base * Math.min(border * 3, 1)
    ctx.strokeStyle = fade(palette.stroke, 0.55)
    ctx.lineWidth = 2
    if (border < 1) {
      ctx.setLineDash([(box.width + box.height) * 2 * border, (box.width + box.height) * 2])
    } else if (zone.dashed) ctx.setLineDash([11, 8])
    if (zone.sketch && border >= 1) ctx.stroke(this.path(zone.sketch.stroke))
    else ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = base * tint
    for (const item of this.layout.zones[zone.id]) this.item(ctx, item, Infinity)
    ctx.restore()
  }

  /** Places an element: it rises and grows a little while it appears. */
  private appearing(ctx: Context2D, box: Box, appear: number) {
    const t = easeOutExpo(appear)
    const scale = mix(0.96, 1, t)
    ctx.translate(box.x + (box.width * (1 - scale)) / 2, box.y + (box.height * (1 - scale)) / 2 + NODE_RISE * (1 - t))
    ctx.scale(scale, scale)
  }

  private note(ctx: Context2D, note: SceneNote, state: DiagramState) {
    const { alpha, appear } = this.presence(note.id, state)
    if (alpha <= 0) return
    const palette = note.tone ? this.scene.colors.notes[note.tone] : null
    ctx.save()
    ctx.globalAlpha = alpha
    this.appearing(ctx, note.box, appear)
    if (palette) {
      ctx.fillStyle = palette.fill
      ctx.strokeStyle = palette.stroke
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(0, 0, note.box.width, note.box.height, 12)
      ctx.fill()
      if (note.sketch) ctx.stroke(this.path(note.sketch.stroke))
      else ctx.stroke()
    }
    for (const item of this.layout.notes[note.id]) this.item(ctx, item, Infinity)
    ctx.restore()
  }

  private node(ctx: Context2D, node: SceneNode, state: DiagramState) {
    const { ghost, alpha, appear } = this.presence(node.id, state)
    if (ghost > 0) {
      ctx.save()
      ctx.globalAlpha = ghost
      ctx.translate(node.box.x, node.box.y)
      this.card(ctx, node, 1, false)
      ctx.restore()
    }
    if (alpha <= 0) return
    const isLit = state.isLit && this.scene.steps[state.index].lit.includes(node.id)
    ctx.save()
    this.appearing(ctx, node.box, appear)
    if (isLit) {
      ctx.globalAlpha = alpha * easeOutExpo(state.ms / APPEAR_MS)
      this.halo(ctx, node, state.camera.scale)
    }
    ctx.globalAlpha = alpha
    // The icon pops a little after its card.
    const pop = appear >= 1 && state.ms === Infinity ? 1 : this.fresh[state.index].has(node.id)
      ? easeOutExpo((state.ms - ICON_DELAY_MS) / APPEAR_MS)
      : 1
    this.card(ctx, node, pop, true)
    ctx.restore()
  }

  /** The accent ring around both ends of the current hop. */
  private halo(ctx: Context2D, node: SceneNode, scale: number) {
    const { accent } = this.scene.colors
    const gap = 9
    const box = this.outlineBox(node)
    const width = box.width + gap * 2
    const height = box.height + gap * 2
    ctx.beginPath()
    if (node.silhouette === "circle") ctx.ellipse(box.x + box.width / 2, box.y + box.height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
    else ctx.roundRect(box.x - gap, box.y - gap, width, height, node.silhouette === "card" ? 14 + gap : 24)
    ctx.fillStyle = fade(accent, 0.13)
    ctx.fill()
    ctx.strokeStyle = accent
    ctx.lineWidth = this.stroke(2.5, scale)
    ctx.stroke()
  }

  /** The outline from the node's own corner. */
  private outlineBox(node: SceneNode): Box {
    return { ...node.outline, x: node.outline.x - node.box.x, y: node.outline.y - node.box.y }
  }

  private card(ctx: Context2D, node: SceneNode, iconScale: number, hasShadow: boolean) {
    const { colors } = this.scene
    const palette = colors.nodes[node.color]
    const box = this.outlineBox(node)
    const body = this.silhouette(node, box)
    ctx.save()
    if (hasShadow) this.shadow(ctx, { blur: 22, y: 7, color: colors.dark ? "rgba(0, 0, 0, 0.42)" : "rgba(15, 23, 42, 0.13)" })
    ctx.fillStyle = palette.fill
    ctx.fill(body.outline)
    ctx.restore()
    ctx.strokeStyle = palette.stroke
    ctx.lineWidth = 2
    if (node.sketch) {
      ctx.save()
      ctx.translate(box.x, box.y)
      ctx.stroke(this.path(node.sketch.stroke))
      ctx.restore()
    } else {
      ctx.stroke(body.outline)
      if (body.rim) ctx.stroke(body.rim)
    }
    const { icon, items } = this.layout.nodes[node.id]
    const image = this.assets.icons.get(iconKeyOf(node) ?? "")
    if (icon && image && iconScale > 0) {
      const size = icon.width * mix(0.6, 1, iconScale)
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * iconScale
      ctx.drawImage(image, icon.x + (icon.width - size) / 2, icon.y + (icon.height - size) / 2, size, size)
      ctx.globalAlpha = alpha
    }
    for (const item of items) this.item(ctx, item, Infinity)
  }

  private silhouette(node: SceneNode, box: Box): { outline: Path2D; rim: Path2D | null } {
    const { x, y, width: w, height: h } = box
    const outline = new Path2D()
    let rim: Path2D | null = null
    switch (node.silhouette) {
      case "card":
        outline.roundRect(x, y, w, h, 14)
        break
      case "pill":
        outline.roundRect(x, y, w, h, Math.min(w, h) / 2)
        break
      case "circle":
        outline.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
        break
      case "diamond":
      case "hexagon": {
        const cut = node.silhouette === "diamond" ? 0.5 : 0.25
        outline.moveTo(x, y + h / 2)
        outline.lineTo(x + w * cut, y)
        outline.lineTo(x + w * (1 - cut), y)
        outline.lineTo(x + w, y + h / 2)
        outline.lineTo(x + w * (1 - cut), y + h)
        outline.lineTo(x + w * cut, y + h)
        outline.closePath()
        break
      }
      case "cylinder": {
        const ry = h * 0.1
        outline.ellipse(x + w / 2, y + ry, w / 2, ry, 0, Math.PI, Math.PI * 2)
        outline.ellipse(x + w / 2, y + h - ry, w / 2, ry, 0, 0, Math.PI)
        outline.closePath()
        rim = new Path2D()
        rim.ellipse(x + w / 2, y + ry, w / 2, ry, 0, 0, Math.PI)
        break
      }
      case "queue": {
        const rx = w * 0.07
        outline.ellipse(x + w - rx, y + h / 2, rx, h / 2, 0, -Math.PI / 2, Math.PI / 2)
        outline.ellipse(x + rx, y + h / 2, rx, h / 2, 0, Math.PI / 2, Math.PI * 1.5)
        outline.closePath()
        rim = new Path2D()
        rim.ellipse(x + w - rx, y + h / 2, rx, h / 2, 0, Math.PI / 2, Math.PI * 1.5)
        break
      }
    }
    return { outline, rim }
  }

  /** Lines and packets keep their width on screen, within reason, whatever the zoom. */
  private stroke(width: number, scale: number): number {
    return width / Math.min(Math.max(scale, 0.55), 1.1)
  }

  private edge(ctx: Context2D, edge: SceneEdge, state: DiagramState, isActive: boolean) {
    const { colors, steps } = this.scene
    const isShown = this.shown[state.index].has(edge.id)
    if (!isShown && this.scene.kind === "lesson") return
    const packet = steps[state.index].active.find((item) => item.edgeId === edge.id)
    const isNew = isShown && this.fresh[state.index].has(edge.id)
    const drawn = isNew ? easeInOutCubic(state.stepMs / (DRAW_ON_SHARE * STEP_TRAVEL_MS)) : 1
    const routes = this.routes.get(edge.id)!
    const scale = state.camera.scale
    const neutral = isShown ? 0.45 : 0.45 * FOCUS.ahead
    const backwards = isNew && packet?.reversed === true
    if (isNew && drawn < 1 && this.scene.kind !== "lesson") {
      this.line(ctx, edge, routes, colors.edge, 0.45 * FOCUS.ahead * (1 - drawn), 1, false, scale)
    }
    if (isActive) {
      const lit = isNew ? 1 : easeOutExpo(state.ms / FOCUS_MS)
      if (lit < 1) this.line(ctx, edge, routes, colors.edge, neutral * (1 - lit), 1, false, scale)
      this.line(ctx, edge, routes, colors.accent, lit, drawn, backwards, scale)
    } else {
      this.line(ctx, edge, routes, colors.edge, neutral, drawn, backwards, scale)
    }
  }

  /** The drawn share of a connection, from its start (or its end, `backwards`). */
  private line(
    ctx: Context2D,
    edge: SceneEdge,
    { main, strokes }: { main: Route; strokes: Route[] },
    color: string,
    alpha: number,
    share: number,
    backwards: boolean,
    scale: number,
  ) {
    if (alpha <= 0 || share <= 0) return
    const head = this.stroke(9, scale)
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = this.stroke(2.5, scale)
    ctx.lineJoin = "round"
    ctx.lineCap = edge.dash ? "butt" : "round"
    ctx.beginPath()
    for (const route of strokes) {
      const length = lengthOf(route)
      // The line stops inside a triangle, so its tip stays sharp.
      const from = edge.heads.start === "arrow" || edge.heads.start === "triangle" ? head * 0.8 : 0
      const to = length - (edge.heads.end === "arrow" || edge.heads.end === "triangle" ? head * 0.8 : 0)
      if (to <= from) continue
      const points = backwards ? sliceOf(route, mix(to, from, share), to) : sliceOf(route, from, mix(from, to, share))
      if (this.scene.theme === "sketch" && points.length > 2) {
        ctx.moveTo(points[0].x, points[0].y)
        for (let index = 1; index < points.length - 1; index += 1) {
          const next = points[index + 1]
          ctx.quadraticCurveTo(points[index].x, points[index].y, (points[index].x + next.x) / 2, (points[index].y + next.y) / 2)
        }
        ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y)
      } else {
        points.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)))
      }
    }
    if (edge.dash) ctx.setLineDash(edge.dash)
    ctx.stroke()
    ctx.setLineDash([])
    const isFull = share >= 1
    if (isFull || !backwards) this.head(ctx, main, "end", isFull ? edge.heads.end : "none", head)
    if (isFull || backwards) this.head(ctx, main, "start", isFull ? edge.heads.start : "none", head)
    ctx.restore()
  }

  private head(ctx: Context2D, route: Route, at: "start" | "end", kind: SceneEdge["heads"]["end"], size: number) {
    if (kind === "none") return
    const length = lengthOf(route)
    const tip = at === "end" ? route.points[route.points.length - 1] : route.points[0]
    const back = pointAt(route, at === "end" ? Math.max(length - size, 0) : Math.min(size, length))
    const angle = Math.atan2(tip.y - back.y, tip.x - back.x)
    ctx.save()
    ctx.translate(tip.x, tip.y)
    ctx.rotate(angle)
    ctx.beginPath()
    if (kind === "dot") {
      ctx.arc(-size / 2, 0, size / 2, 0, Math.PI * 2)
      ctx.fill()
    } else if (kind === "bar") {
      ctx.moveTo(0, -size * 0.7)
      ctx.lineTo(0, size * 0.7)
      ctx.stroke()
    } else {
      ctx.moveTo(0, 0)
      ctx.lineTo(-size * 1.25, -size * 0.68)
      ctx.lineTo(-size * 1.25, size * 0.68)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  /** The protocol pill: on the active connection and the ones already travelled. */
  private edgeLabel(ctx: Context2D, edge: SceneEdge, state: DiagramState, isActive: boolean) {
    const { label } = edge
    if (!label || !this.shown[state.index].has(edge.id)) return
    const { colors } = this.scene
    const isNew = this.fresh[state.index].has(edge.id)
    const appear = isNew ? easeOutExpo((state.stepMs - DRAW_ON_SHARE * STEP_TRAVEL_MS * 0.5) / APPEAR_MS) : 1
    if (appear <= 0) return
    ctx.save()
    ctx.globalAlpha *= appear * (isActive || !state.isLit ? 1 : 0.75)
    ctx.beginPath()
    ctx.roundRect(label.x - label.width / 2, label.y - label.height / 2, label.width, label.height, label.height / 2)
    ctx.fillStyle = colors.elevated
    ctx.fill()
    ctx.strokeStyle = isActive ? colors.accent : colors.border
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = isActive ? colors.accentInk : colors.muted
    this.font(ctx, { family: "mono", weight: 500, size: 14 })
    ctx.textAlign = "center"
    ctx.fillText(label.text, label.x, label.y + 5)
    ctx.restore()
  }

  // Packets.

  private packets(ctx: Context2D, step: StoryStep, index: number, ms: number, camera: Camera, isTour: boolean) {
    if (step.active.length === 0 || ms < 0) return
    const lap = step.loop ? ms % loopPeriodMs(step) : ms
    const at = step.loop ? Math.floor(lap / STEP_TRAVEL_MS) : 0
    const packet = step.active[at]
    if (!packet) return
    const isNew = !isTour && this.fresh[index].has(packet.edgeId) && ms < STEP_TRAVEL_MS
    // A request rests on arrival; a lesson's route starts over.
    const own = step.loop ? lap - at * STEP_TRAVEL_MS : Math.min(ms, stepTravelMs(packet))
    ctx.save()
    ctx.transform(camera.scale, 0, 0, camera.scale, camera.x, camera.y)
    for (let copy = 0; copy < packet.packets; copy += 1) {
      this.packet(ctx, packet, own - copy * REPLICATION_LAG * STEP_TRAVEL_MS, isNew, camera.scale)
    }
    ctx.restore()
  }

  /** A dot with its fading trail; hollow for a response, async and stream. */
  private packet(ctx: Context2D, packet: StoryPacket, ms: number, isNew: boolean, scale: number) {
    const route = this.routes.get(packet.edgeId)?.main
    if (!route || ms < 0) return
    const { colors } = this.scene
    const length = lengthOf(route)
    const radius = 5 / Math.min(scale, 1.1)
    const spot = (at: number) => {
      const along = at < 0 ? null : packetAt(packet, at, isNew)
      return along === null ? null : pointAt(route, along * length)
    }
    const now = spot(ms)
    if (!now) return
    for (let frame = TRAIL_FRAMES; frame > 0; frame -= 1) {
      const past = spot(ms - frame * TRAIL_STEP_MS * this.scene.speed)
      if (!past) continue
      ctx.globalAlpha = 0.42 * (1 - frame / (TRAIL_FRAMES + 1))
      ctx.fillStyle = colors.accent
      ctx.beginPath()
      ctx.arc(past.x, past.y, radius * (1 - frame * 0.07), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    const glow = ctx.createRadialGradient(now.x, now.y, radius * 0.6, now.x, now.y, radius * 3.4)
    glow.addColorStop(0, fade(colors.accent, 0.45))
    glow.addColorStop(1, fade(colors.accent, 0))
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(now.x, now.y, radius * 3.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(now.x, now.y, radius * 1.15, 0, Math.PI * 2)
    ctx.fillStyle = packet.hollow || packet.response ? colors.base : colors.accent
    ctx.fill()
    if (packet.hollow || packet.response) {
      ctx.strokeStyle = colors.accent
      ctx.lineWidth = radius * 0.55
      ctx.stroke()
    }
  }

  // Overlays.

  private overlays(ctx: Context2D, part: Part, at: number, ms: number) {
    const before = this.previousKeys[at]
    for (const overlay of part.overlays) {
      const own = ms - (overlay.delay ?? 0) * 1000
      const t = before.has(overlay.key) ? 1 : easeOutExpo(own / OVERLAY_MS)
      if (t > 0) this.items(ctx, overlay, t, own)
    }
  }

  /** A part's overlays; drawn once when they have all finished appearing. */
  private cards(ctx: Context2D, part: Part, at: number, ms: number) {
    if (ms < this.overlaysSettledAt(part.overlays)) this.overlays(ctx, part, at, ms)
    else this.whole(ctx, this.layer(`cards:${at}`, (layer) => this.overlays(layer, part, at, Infinity)))
  }

  /** Real ms after which none of these overlays changes any more. */
  private overlaysSettledAt(overlays: readonly Overlay[]): number {
    return Math.max(
      0,
      ...overlays.map((overlay) => {
        const isTyped = overlay.items.some((item) => item.type === "text" && item.typed)
        const isCounted = overlay.items.some((item) => item.type === "text" && item.count)
        return (overlay.delay ?? 0) * 1000 + Math.max(OVERLAY_MS, isTyped ? TYPE_MOST_MS : 0, isCounted ? COUNT_MS : 0)
      }),
    )
  }

  private items(ctx: Context2D, overlay: Overlay, t: number, ms: number) {
    ctx.save()
    ctx.globalAlpha *= t
    ctx.translate(overlay.box.x, overlay.box.y + (1 - t) * OVERLAY_RISE)
    overlay.items.forEach((item, index) => {
      this.item(ctx, item, ms)
      // The arrow sits on its card's edge, under the text.
      if (index === 0 && overlay.arrow) this.arrow(ctx, overlay.box, overlay.arrow)
    })
    ctx.restore()
  }

  private arrow(ctx: Context2D, box: Box, { side, at }: NonNullable<Overlay["arrow"]>) {
    const { colors } = this.scene
    const size = 11
    ctx.save()
    // Drawn as if on the top edge, then turned to its side.
    if (side === "top") ctx.translate(at, 0)
    else if (side === "bottom") ctx.translate(at, box.height)
    else if (side === "left") ctx.translate(0, at)
    else ctx.translate(box.width, at)
    ctx.rotate({ top: 0, right: Math.PI / 2, bottom: Math.PI, left: -Math.PI / 2 }[side])
    ctx.beginPath()
    ctx.moveTo(-size, 1.5)
    ctx.lineTo(0, -size)
    ctx.lineTo(size, 1.5)
    ctx.fillStyle = colors.elevated
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-size, 0)
    ctx.lineTo(0, -size)
    ctx.lineTo(size, 0)
    ctx.strokeStyle = colors.border
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.restore()
  }

  /** One segment per step: done ones tinted, the current one filling. */
  private progress(ctx: Context2D, current: number, share: number) {
    const { colors, steps } = this.scene
    const { x, y, width, height, gap } = this.layout.progress
    const segment = (width - gap * (steps.length - 1)) / steps.length
    const bar = (left: number, length: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(left, y, length, height, height / 2)
      ctx.fill()
    }
    steps.forEach((_, index) => {
      const left = x + index * (segment + gap)
      bar(left, segment, index < current ? fade(colors.accent, 0.5) : fade(colors.primary, 0.12))
      if (index === current) bar(left, Math.min(Math.max(segment * share, height), segment), colors.accent)
    })
  }

  private item(ctx: Context2D, item: DrawItem, ms: number) {
    if (item.type === "rect") {
      ctx.beginPath()
      ctx.roundRect(item.x, item.y, item.width, item.height, item.radius)
      if (item.fill) {
        ctx.save()
        if (item.shadow) this.shadow(ctx, item.shadow)
        ctx.fillStyle = item.fill
        ctx.fill()
        ctx.restore()
      }
      if (item.stroke) {
        ctx.strokeStyle = item.stroke
        ctx.lineWidth = item.lineWidth ?? 1
        ctx.stroke()
      }
      return
    }
    if (item.type === "path") {
      ctx.save()
      ctx.translate(item.x, item.y)
      ctx.scale(item.scale, item.scale)
      ctx.lineWidth = item.lineWidth
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      if (item.fill) {
        ctx.fillStyle = item.fill
        ctx.fill(this.path(item.d))
      }
      if (item.stroke) {
        ctx.strokeStyle = item.stroke
        ctx.stroke(this.path(item.d))
      }
      ctx.restore()
      return
    }
    let text = item.text
    if (item.count && ms < COUNT_MS) text = countText(item.count, easeOutExpo(ms / COUNT_MS))
    if (item.typed) {
      const { before, total } = item.typed
      const typing = Math.min((total / TYPE_CHARS_PER_SECOND) * 1000, TYPE_MOST_MS)
      const typed = Math.floor(total * clamp01(ms / typing)) - before
      if (typed <= 0) return
      text = text.slice(0, typed)
    }
    this.font(ctx, item.font, item.spacing)
    ctx.textAlign = item.align ?? "left"
    if (typeof item.color === "string") ctx.fillStyle = item.color
    else {
      const gradient = ctx.createLinearGradient(item.x, 0, item.x + item.width, 0)
      gradient.addColorStop(0, item.color.from)
      gradient.addColorStop(1, item.color.to)
      ctx.fillStyle = gradient
    }
    ctx.fillText(text, item.x, item.y)
    if (item.strike) ctx.fillRect(item.x, item.y - item.font.size * 0.32, item.width, 1.6)
  }

  private font(ctx: Context2D, font: TextFont, spacing = 0) {
    ctx.font = fontOf(font, this.assets.fonts, this.scene.theme === "sketch")
    // Widths that scale exactly, so 720p and 4K break and place text alike.
    ctx.textRendering = "geometricPrecision"
    ctx.letterSpacing = `${spacing}px`
    ctx.textBaseline = "alphabetic"
  }

  /** Shadows ignore the transform: their sizes are in output pixels. */
  private shadow(ctx: Context2D, { blur, y, color }: { blur: number; y: number; color: string }) {
    const { a } = ctx.getTransform()
    ctx.shadowColor = color
    ctx.shadowBlur = blur * a
    ctx.shadowOffsetY = y * a
  }

  private path(d: string): Path2D {
    let path = this.paths.get(d)
    if (!path) {
      path = new Path2D(d)
      this.paths.set(d, path)
    }
    return path
  }

  // Whole-frame layers, drawn once.

  /** Draws a frame-sized layer, pixel for pixel. */
  private whole(ctx: Context2D, layer: AnyCanvas) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(layer, 0, 0)
    ctx.restore()
  }

  /** Frame-sized canvases are big in 4K: only the latest few are kept. */
  private layer(key: string, draw: (ctx: Context2D) => void): AnyCanvas {
    const cached = this.layers.get(key)
    if (cached) return cached
    for (const old of this.layers.keys()) {
      if (this.layers.size < 5) break
      if (old === "backdrop" || old === "edges") continue
      this.layers.delete(old)
    }
    const canvas = this.createCanvas(this.size.width, this.size.height)
    const ctx = canvas.getContext("2d") as Context2D | null
    if (!ctx) throw new Error("No 2D context")
    ctx.setTransform(this.unit, 0, 0, this.unit, 0, 0)
    draw(ctx)
    this.layers.set(key, canvas)
    return canvas
  }

  /**
   * The base color, a very soft vignette and a faint dot grid. A GIF keeps
   * the base color only: gradients and dots weigh a lot in 256 colors.
   */
  private backdrop(): AnyCanvas {
    return this.layer("backdrop", (ctx) => {
      const { colors, frame, format } = this.scene
      const { width, height } = frame
      ctx.fillStyle = colors.base
      ctx.fillRect(0, 0, width, height)
      if (format === "gif") return
      const reach = Math.hypot(width, height) / 2
      const vignette = ctx.createRadialGradient(width / 2, height / 2, reach * 0.55, width / 2, height / 2, reach)
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)")
      vignette.addColorStop(1, colors.dark ? "rgba(0, 0, 0, 0.28)" : fade(colors.primary, 0.045))
      ctx.fillStyle = vignette
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = fade(colors.primary, colors.dark ? 0.06 : 0.08)
      for (let y = 16; y < height; y += 32) {
        for (let x = 12; x < width; x += 32) {
          ctx.beginPath()
          ctx.arc(x, y, 1.3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    })
  }

  /** The backdrop outside the diagram's area, fading in over its edges. */
  private softEdges(): AnyCanvas {
    return this.layer("edges", (ctx) => {
      const { area } = this.layout
      const { frame, preset, kind } = this.scene
      const soft = 26
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(this.backdrop(), 0, 0)
      ctx.restore()
      ctx.globalCompositeOperation = "destination-out"
      const { width } = frame
      const hole = ctx.createLinearGradient(0, area.y - soft, 0, area.y + area.height + soft)
      const share = soft / (area.height + soft * 2)
      hole.addColorStop(0, "rgba(0, 0, 0, 0)")
      hole.addColorStop(share, "rgba(0, 0, 0, 1)")
      hole.addColorStop(1 - share, "rgba(0, 0, 0, 1)")
      hole.addColorStop(1, "rgba(0, 0, 0, 0)")
      ctx.fillStyle = hole
      // A 16:9 lesson has its panel on the right.
      const right = preset === "wide" && kind === "lesson" ? area.x + area.width + 12 : width
      ctx.fillRect(0, area.y - soft, right, area.height + soft * 2)
      ctx.globalCompositeOperation = "source-over"
    })
  }

  /** The diagram after a step, blurred behind the chapter card. */
  private blurred(index: number): AnyCanvas {
    return this.layer(`blur:${index}`, (ctx) => {
      const sharp = this.createCanvas(this.size.width, this.size.height)
      const own = sharp.getContext("2d") as Context2D | null
      if (!own) throw new Error("No 2D context")
      own.drawImage(this.backdrop(), 0, 0)
      own.setTransform(this.unit, 0, 0, this.unit, 0, 0)
      this.diagram(own, this.settled(index))
      const { width, height } = this.size
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      // Safari has no canvas filters.
      const hasFilters: boolean = "filter" in ctx
      if (hasFilters) {
        // The edges of a blur are see-through: the sharp frame goes below.
        ctx.drawImage(sharp, 0, 0)
        ctx.filter = `blur(${INTERLUDE_BLUR * this.unit}px)`
        ctx.drawImage(sharp, 0, 0)
        ctx.filter = "none"
      } else {
        // Scaled down, then up.
        const small = this.createCanvas(Math.ceil(width / 8), Math.ceil(height / 8))
        const tiny = small.getContext("2d") as Context2D | null
        tiny?.drawImage(sharp, 0, 0, small.width, small.height)
        ctx.drawImage(small, 0, 0, width, height)
      }
      ctx.fillStyle = fade(this.scene.colors.base, 0.35)
      ctx.fillRect(0, 0, width, height)
    })
  }
}

/** A CSS font for the canvas; the hand-drawn font has one weight. */
export function fontOf({ family, weight, size }: TextFont, fonts: FontFamilies, sketch: boolean): string {
  return `${sketch && family === "sans" ? 400 : weight} ${size}px ${fonts[family]}`
}
