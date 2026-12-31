import { STEP_TRAVEL_MS } from "@/lib/flow-timing"
import { placeHopCard, type HopCardPlacement, type HopCardSpacing } from "@/lib/hop-card-placement"
import { fitBlock, shifted, Stack, type Block, type DrawItem, type Measure } from "@/lib/video/drawing"
import {
  brand,
  calloutBlock,
  captionContent,
  chapterChips,
  endBlock,
  footer,
  interludeBlock,
  lessonContent,
  metricTiles,
  panel,
  titleBlock,
  titleList,
  type Kit,
} from "@/lib/video/overlays"
import type { StepRole } from "@/lib/video/texts"
import type { Box, Point, SceneNode, SceneNote, VideoScene } from "@/lib/video/types"

/**
 * Where everything goes in a video's frame (spec 49): one layout per format,
 * the overlays of each part, and the camera of each step. Pure: the same
 * scene and the same text measures give the same layout.
 */

/** Looks at the diagram: world point `p` is drawn at `p × scale + (x, y)`. */
export interface Camera {
  scale: number
  x: number
  y: number
}

/** A camera per connection of a lesson's route (or per new component), in turn. */
export interface Tour {
  stops: Camera[]
  /** 1× ms spent on each: a packet's travel, or time to look at a component. */
  stopMs: number
}

/**
 * A piece of the frame above the diagram. When the previous part did not
 * show its `key`, it slides up and fades in.
 */
export interface Overlay {
  key: string
  box: Box
  /** Relative to the box. */
  items: DrawItem[]
  /** Seconds to wait before it appears. */
  delay?: number
  /** Points at the component it explains. */
  arrow?: { side: HopCardPlacement["side"]; at: number }
}

/** One segment per step. */
export interface ProgressBar extends Box {
  gap: number
}

export interface VideoLayout {
  title: Overlay[]
  steps: Overlay[][]
  interludes: Overlay[][]
  end: Overlay[]
  /** The camera of each step (its first one, when the step has a tour). */
  cameras: Camera[]
  /** Lesson steps too wide to read at once: the camera travels them. */
  tours: (Tour | null)[]
  endCamera: Camera
  /** The diagram fades out above and below (and right of) this area. */
  area: Box
  progress: ProgressBar
  /** Bottom right, on every frame. */
  mark: Overlay
  /** Each component's name, technology and icon box, from its box's corner. */
  nodes: Record<string, NodeLayout>
  notes: Record<string, DrawItem[]>
  /** Zone titles, from the zone's corner. */
  zones: Record<string, DrawItem[]>
}

export interface NodeLayout {
  items: DrawItem[]
  icon: Box | null
}

/** Names below this size on screen are hard to read: the camera moves in. */
export const READABLE_NAME = 14
const NAME_SIZE = 20
/** Below this, a lesson's route is no longer shown whole: the camera travels it. */
const LEAST_NAME = 10
/** Closest camera on a tour, so it does not pump in and out. */
const TOUR_SCALE = 0.95
/** The camera moves in at most this much past the whole diagram (16:9). */
const MAX_ZOOM = 1.6
/** Largest scale of the diagram, whatever the room. */
const MAX_SCALE = 1.25
const CALLOUT_SPACING: HopCardSpacing = { labelRoom: 0, gap: 24, margin: 6, arrowInset: 34 }
/** Callouts wait for the camera. */
const CALLOUT_DELAY = 0.6

function overlayOf(key: string, block: Block, x: number, y: number): Overlay {
  return { key, box: { x, y, width: block.width, height: block.height }, items: block.items }
}

function boundsOf(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x, y, width: right - x, height: bottom - y }
}

function boundsOfPoints(points: readonly Point[]): Box {
  return boundsOf(points.map((point) => ({ ...point, width: 0, height: 0 })))
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

export function onScreen(box: Box, camera: Camera): Box {
  return {
    x: box.x * camera.scale + camera.x,
    y: box.y * camera.scale + camera.y,
    width: box.width * camera.scale,
    height: box.height * camera.scale,
  }
}

function fitScale(bounds: Box, area: Box, padding: number): number {
  return Math.min(
    (area.width - padding * 2) / Math.max(bounds.width, 1),
    (area.height - padding * 2) / Math.max(bounds.height, 1),
  )
}

function centered(bounds: Box, area: Box, scale: number, dx = 0, dy = 0): Camera {
  return {
    scale,
    x: area.x + area.width / 2 + dx - (bounds.x + bounds.width / 2) * scale,
    y: area.y + area.height / 2 + dy - (bounds.y + bounds.height / 2) * scale,
  }
}

/** Moves the camera so the diagram fills the area rather than leaving it half empty. */
function filled(camera: Camera, whole: Box, area: Box, padding: number): Camera {
  const along = (position: number, start: number, size: number, from: number, room: number) => {
    const scaled = size * camera.scale
    if (scaled <= room) return from + (room - scaled) / 2 - start * camera.scale
    const most = from - start * camera.scale
    return Math.min(Math.max(position, most + room - scaled), most)
  }
  return {
    scale: camera.scale,
    x: along(camera.x, whole.x, whole.width, area.x + padding, area.width - padding * 2),
    y: along(camera.y, whole.y, whole.height, area.y + padding, area.height - padding * 2),
  }
}

function nodeLayout(node: SceneNode, { colors, measure }: Kit): NodeLayout {
  const palette = colors.nodes[node.color]
  const outline = { ...node.outline, x: node.outline.x - node.box.x, y: node.outline.y - node.box.y }
  const text = (width: number, height: number, align?: "center") =>
    fitBlock(height, 0.6, (scale) =>
      new Stack(width, measure)
        .text(node.label, { family: "sans", weight: 600, size: NAME_SIZE * scale }, palette.text, { lineHeight: 1.18, align, maxLines: 3 })
        .gap(node.subtitle ? 3 : 0)
        .text(node.subtitle ?? "", { family: "mono", weight: 400, size: 14 * scale }, node.tech || !align ? colors.muted : palette.text, {
          lineHeight: 1.25,
          align,
          maxLines: 2,
        })
        .done(),
    )
  if (node.silhouette === "circle" && node.kind) {
    const label = text(node.box.width, node.box.height - outline.height - 6, "center")
    const side = 48
    return {
      icon: { x: outline.x + (outline.width - side) / 2, y: outline.y + (outline.height - side) / 2, width: side, height: side },
      items: shifted(label.items, 0, outline.height + 8),
    }
  }
  // Room taken by the outline itself: a cylinder's rim, a queue's round ends.
  const inset = {
    top: node.silhouette === "cylinder" ? outline.height * 0.2 : 8,
    bottom: 8,
    x: node.silhouette === "queue" ? outline.width * 0.1 + 6 : 16,
    right: node.silhouette === "queue" ? outline.width * 0.2 : 14,
  }
  if (node.silhouette === "diamond" || node.silhouette === "hexagon") {
    inset.x = outline.width * 0.22
    inset.right = inset.x
  }
  const height = outline.height - inset.top - inset.bottom
  if (!node.kind || node.stacked) {
    const side = node.kind ? 36 : 0
    const width = outline.width - 20
    const label = text(node.kind ? width : outline.width - inset.x - inset.right, height - (side ? side + 6 : 0), "center")
    const top = outline.y + inset.top + (height - label.height - (side ? side + 6 : 0)) / 2
    return {
      icon: side ? { x: outline.x + (outline.width - side) / 2, y: top, width: side, height: side } : null,
      items: shifted(label.items, outline.x + (node.kind ? 10 : inset.x), top + (side ? side + 6 : 0)),
    }
  }
  const side = 36
  const left = inset.x + side + 13
  const label = text(outline.width - left - inset.right, height)
  const middle = outline.y + inset.top + height / 2
  return {
    icon: { x: outline.x + inset.x, y: middle - side / 2, width: side, height: side },
    items: shifted(label.items, outline.x + left, middle - label.height / 2),
  }
}

function noteLayout(note: SceneNote, { colors, measure }: Kit): DrawItem[] {
  const palette = note.tone ? colors.notes[note.tone] : null
  const pad = palette ? 16 : 0
  const block = fitBlock(note.box.height - pad * 1.5, 0.6, (scale) => {
    const stack = new Stack(note.box.width - pad * 2, measure)
    if (palette) stack.text(note.toneLabel, { family: "sans", weight: 600, size: 13 * scale }, palette.stroke).gap(3)
    for (const line of note.text.split("\n")) {
      stack.text(line, { family: "sans", weight: 400, size: (palette ? 16 : 20) * scale }, palette?.text ?? colors.primary, { lineHeight: 1.35 })
    }
    return stack.done()
  })
  return shifted(block.items, pad, palette ? pad * 0.75 : 0)
}

/** The step's part of the diagram: what the camera must show. */
export function activeBounds(scene: VideoScene, index: number): Box {
  const step = scene.steps[index]
  const ids = new Set([...step.lit, ...(step.loop ? step.fresh : [])])
  const active = new Set(step.active.map((packet) => packet.edgeId))
  const edges = scene.edges.filter((edge) => active.has(edge.id))
  for (const edge of edges) {
    ids.add(edge.source)
    ids.add(edge.target)
  }
  const boxes = [...scene.nodes, ...scene.notes].filter((item) => ids.has(item.id)).map((item) => item.box)
  if (boxes.length === 0) return shownBounds(scene, index)
  return boundsOf([...boxes, ...edges.map((edge) => boundsOfPoints(edge.points))])
}

function shownBounds(scene: VideoScene, index: number): Box {
  const shown = new Set(scene.steps[index].shown)
  const boxes = [...scene.zones, ...scene.nodes, ...scene.notes].filter((item) => shown.has(item.id)).map((item) => item.box)
  return boundsOf(boxes)
}

/** The lit connections, as thin boxes, and their protocol pills: callouts keep off them. */
function activeRoute(scene: VideoScene, index: number): Box[] {
  const active = new Set(scene.steps[index].active.map((packet) => packet.edgeId))
  return scene.edges
    .filter((edge) => active.has(edge.id))
    .flatMap(({ points, label }) => [
      ...points.slice(1).flatMap((point, at) => {
        const line = boundsOfPoints([points[at], point])
        // The rounded corners are many tiny pieces: the straight runs are enough.
        return line.width + line.height < 24 ? [] : { x: line.x - 6, y: line.y - 6, width: line.width + 12, height: line.height + 12 }
      }),
      ...(label ? [{ ...label, x: label.x - label.width / 2, y: label.y - label.height / 2 }] : []),
    ])
}

interface Callout {
  role: StepRole
  block: Block
  node: SceneNode
}

/** Role callouts next to their components, or null when they hide a lit one. */
function placeCallouts(scene: VideoScene, index: number, callouts: readonly Callout[], camera: Camera, area: Box) {
  const step = scene.steps[index]
  const shown = new Set(step.shown)
  const local = (box: Box): Box => {
    const seen = onScreen(box, camera)
    return { ...seen, x: seen.x - area.x, y: seen.y - area.y }
  }
  const lit = scene.nodes.filter((node) => step.lit.includes(node.id) || callouts.some((item) => item.node === node))
  const others = scene.nodes.filter((node) => shown.has(node.id) && !lit.includes(node)).map((node) => local(node.box))
  const route = activeRoute(scene, index).map(local)
  const taken: Box[] = []
  const overlays: Overlay[] = []
  let isClear = true
  for (const { block, node } of callouts) {
    const place = placeHopCard({
      target: local(node.box),
      source: local(node.box),
      others,
      avoid: [...lit.filter((item) => item !== node).map((item) => local(item.box)), ...taken, ...route],
      card: block,
      viewport: area,
      spacing: CALLOUT_SPACING,
    })
    const box = { x: place.x, y: place.y, width: block.width, height: block.height }
    const inside = box.x >= 0 && box.y >= 0 && box.x + box.width <= area.width + 0.5 && box.y + box.height <= area.height + 0.5
    if (!inside || taken.some((other) => overlaps(box, other)) || lit.some((item) => overlaps(box, local(item.box)))) isClear = false
    taken.push(box)
    overlays.push({
      key: `role:${index}:${node.id}`,
      box: { ...box, x: box.x + area.x, y: box.y + area.y },
      items: block.items,
      delay: CALLOUT_DELAY,
      arrow: { side: place.side, at: place.arrow },
    })
  }
  return { overlays, isClear }
}

/** What a step adds: its new components, else its new connections. */
export function appearingIn(scene: VideoScene, index: number): Box[] {
  const isFresh = ({ id }: { id: string }) => scene.steps[index].fresh.includes(id)
  const nodes = scene.nodes.filter(isFresh).map((node) => node.box)
  return nodes.length > 0 ? nodes : scene.edges.filter(isFresh).map((edge) => hopBounds(scene, edge.id))
}

/** Time to look at one of a step's new components (1× ms). */
const LOOK_MS = 2400

/**
 * The camera of a lesson step when its own (`camera`) is too far to read:
 * what appears, then each connection of the route in turn, as the packet
 * travels it. Without a route it goes from one new element to the next;
 * with nothing new either, it stays where it was (`camera` null).
 */
function lessonView(
  scene: VideoScene,
  index: number,
  camera: Camera,
  area: Box,
  wide: boolean,
): { camera: Camera | null; tour: Tour | null } {
  const step = scene.steps[index]
  if (!step.loop || NAME_SIZE * camera.scale >= LEAST_NAME) return { camera, tour: null }
  const whole = shownBounds(scene, index)
  const padding = 26
  const most = wide ? fitScale(whole, area, padding) * MAX_ZOOM : TOUR_SCALE
  const on = (bounds: Box) => {
    const scale = Math.min(fitScale(bounds, area, padding), most)
    return filled(centered(bounds, area, scale), whole, area, padding)
  }
  const isReadable = (view: Camera) => NAME_SIZE * view.scale >= LEAST_NAME
  const fresh = appearingIn(scene, index)
  const appearing = fresh.length > 0 ? on(boundsOf(fresh)) : null
  if (step.active.length > 0) {
    const stops = step.active.map((packet) => on(hopBounds(scene, packet.edgeId)))
    return { camera: appearing && isReadable(appearing) ? appearing : stops[0], tour: { stops, stopMs: STEP_TRAVEL_MS } }
  }
  if (!appearing) return { camera: wide ? camera : null, tour: null }
  if (isReadable(appearing)) return { camera: appearing, tour: null }
  const stops = fresh.map(on)
  return { camera: stops[0], tour: { stops, stopMs: LOOK_MS } }
}

/** A connection with the components at both ends. */
export function hopBounds(scene: VideoScene, edgeId: string): Box {
  const edge = scene.edges.find((item) => item.id === edgeId)!
  const ends = scene.nodes.filter((node) => node.id === edge.source || node.id === edge.target)
  return boundsOf([...ends.map((node) => node.box), boundsOfPoints(edge.points)])
}

/** Off-center cameras tried to make room for the callouts, nearest first. */
const SHIFTS: readonly (readonly [number, number])[] = [
  [0, 0], [0, 0.18], [0, -0.18], [0.18, 0], [-0.18, 0], [0, 0.28], [0, -0.28], [0.28, 0], [-0.28, 0],
  [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2],
]

/**
 * The camera of a step and its callouts, placed together. A camera that
 * shows the whole diagram leaves it for the callouts only if it `canMove`.
 */
function stepView(
  scene: VideoScene,
  index: number,
  callouts: readonly Callout[],
  area: Box,
  { follow, canMove, least = 0.7 }: { follow: boolean; canMove: boolean; least?: number },
) {
  const whole = scene.kind === "lesson" ? shownBounds(scene, index) : shownBounds(scene, scene.steps.length - 1)
  const active = activeBounds(scene, index)
  const padding = 26
  const fit = Math.min(fitScale(whole, area, padding), MAX_SCALE)
  let scale = fit
  if (follow) scale = Math.min(fitScale(active, area, padding), MAX_SCALE)
  else if (NAME_SIZE * fit < READABLE_NAME) {
    scale = Math.max(fit, Math.min(fit * MAX_ZOOM, fitScale(active, area, padding), MAX_SCALE))
  }
  const still = scale === fit && !follow
  const first = still ? centered(whole, area, fit) : filled(centered(active, area, scale), whole, area, padding)
  const best = { camera: first, ...placeCallouts(scene, index, callouts, first, area) }
  if (best.isClear || (still && !canMove)) return best
  // Move, then step back, until the callouts clear the lit components.
  for (const share of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
    if (share < least) break
    for (const [dx, dy] of SHIFTS) {
      const camera = centered(active, area, scale * share, dx * area.width, dy * area.height)
      const seen = onScreen(active, camera)
      if (seen.x < area.x || seen.y < area.y || seen.x + seen.width > area.x + area.width || seen.y + seen.height > area.y + area.height) continue
      const placed = placeCallouts(scene, index, callouts, camera, area)
      if (placed.isClear) return { camera, ...placed }
    }
  }
  return best
}

export function layoutVideo(scene: VideoScene, measure: Measure): VideoLayout {
  const { colors, frame, safe, texts } = scene
  const kit: Kit = { colors, measure }
  const wide = scene.preset === "wide"
  const isLesson = scene.kind === "lesson"
  const left = safe.left
  const right = frame.width - safe.right
  const width = right - left
  const bottom = frame.height - safe.bottom

  const markBlock = brand(kit, texts.brand, 220, 30)
  const mark = overlayOf("mark", markBlock, right - markBlock.width, bottom - markBlock.height)
  const barWidth = width - markBlock.width - 30
  const footTop = bottom - markBlock.height

  // Top: the project (or lesson) and the chapter chips, beside or below it.
  const chipsRoom = wide ? width * 0.62 : width
  const header = overlayOf("header", brand(kit, texts.header, wide && texts.chapters.length > 0 ? width * 0.36 : width), left, safe.top)
  const chipsY = wide ? safe.top + 2 : safe.top + header.box.height + 18
  const chips = (chapter: number): Overlay[] => {
    if (texts.chapters.length < 2) return []
    const block = chapterChips(kit, texts.chapters, chapter, chipsRoom)
    return [overlayOf(`chips:${chapter}`, block, wide ? right - block.width : left, chipsY)]
  }
  let top = header.box.y + header.box.height + (wide ? 14 : 12)
  if (!wide && texts.chapters.length > 1) top = chipsY + 36 + 14

  // The fixed pieces of the steps: a caption, or a lesson's panel and metrics.
  const fixed: Overlay[][] = texts.steps.map(() => [])
  let area: Box
  let progress: ProgressBar
  if (isLesson) {
    const lessons = texts.steps.map((step) => (step.kind === "lesson" ? step : null))
    const panelWidth = wide ? 640 : width
    const most = wide ? footTop - 16 - safe.top : { square: 520, portrait: 640, vertical: 640, wide: 0 }[scene.preset]
    const foot = 58
    const contents = lessons.map((step) => step && fitBlock(most, 0.55, (scale) => lessonContent(kit, step.panel, panelWidth, scale, foot)))
    const panelHeight = wide ? most : Math.max(...contents.map((block) => block?.height ?? 0))
    const panelBox = { x: right - panelWidth, y: wide ? safe.top : footTop - 14 - panelHeight, width: panelWidth, height: panelHeight }
    const metricsWidth = wide ? panelBox.x - 30 - left : width
    let metricsBottom = top
    lessons.forEach((step, index) => {
      const content = contents[index]
      if (!step || !content) return
      if (step.metrics.length > 0) {
        const tiles = metricTiles(kit, step.metrics, metricsWidth, wide ? 1 : 0.86)
        metricsBottom = Math.max(metricsBottom, top + tiles.height + 14)
        fixed[index].push(overlayOf(`metrics:${JSON.stringify(step.metrics)}`, tiles, left, top))
      }
      fixed[index].push(
        { key: "panel", box: panelBox, items: [panel(colors, panelBox.width, panelBox.height, 30)] },
        { key: `panel:${index}`, box: { ...panelBox, height: content.height }, items: content.items },
      )
    })
    area = wide
      ? { x: 24, y: metricsBottom, width: panelBox.x - 48, height: bottom - metricsBottom }
      : { x: left, y: metricsBottom, width, height: panelBox.y - 12 - metricsBottom }
    progress = { x: panelBox.x + 40, y: panelBox.y + panelBox.height - 32, width: panelBox.width - 80, height: 6, gap: 8 }
  } else {
    const captions = texts.steps.map((step) => (step.kind === "hop" ? step.caption : null))
    const most = { wide: 280, square: 330, portrait: 390, vertical: 400 }[scene.preset]
    const contents = captions.map((caption) => caption && fitBlock(most, 0.55, (scale) => captionContent(kit, caption, width, scale, wide)))
    const height = Math.max(0, ...contents.map((block) => block?.height ?? 0))
    const y = footTop - 16 - height
    contents.forEach((content, index) => {
      if (!content) return
      const box = { x: left, y, width, height }
      const inset = wide ? (height - content.height) / 2 : 0
      fixed[index].push(
        { key: "caption", box, items: [panel(colors, width, height, 30)] },
        { key: `caption:${index}`, box: { ...box, y: y + inset, height: content.height }, items: content.items },
      )
    })
    const end = height > 0 ? y - 16 : footTop - 12
    area = { x: left, y: top, width, height: end - top }
    progress = { x: left, y: footTop + markBlock.height / 2 - 3, width: barWidth, height: 6, gap: 6 }
  }

  // The diagram: a camera a step, with the callouts it leaves room for.
  const byId = new Map(scene.nodes.map((node) => [node.id, node]))
  const calloutWidth = wide ? 440 : 430
  const cameras: Camera[] = []
  const tours: (Tour | null)[] = []
  const steps = texts.steps.map((step, index): Overlay[] => {
    const callouts = (step.kind === "hop" ? step.roles : []).flatMap((role): Callout[] => {
      const node = byId.get(role.id)
      return node ? [{ role, node, block: calloutBlock(kit, role, calloutWidth, 1) }] : []
    })
    let view = stepView(scene, index, callouts, area, { follow: !wide, canMove: !wide })
    // Little room: smaller callouts.
    for (const [scale, canMove] of [[0.88, !wide], [0.76, !wide], [0.66, !wide], [0.88, true], [0.66, true]] as const) {
      if (view.isClear) break
      const smaller = callouts.map((item) => ({ ...item, block: calloutBlock(kit, item.role, calloutWidth * scale, scale) }))
      view = stepView(scene, index, smaller, area, { follow: !wide, canMove, least: scale === 0.66 && canMove ? 0.5 : 0.7 })
    }
    const { camera, tour } = lessonView(scene, index, view.camera, area, wide)
    const before = tours[index - 1]?.stops[0] ?? cameras[index - 1]
    cameras.push(camera ?? before ?? view.camera)
    tours.push(tour)
    return [header, ...chips(scene.steps[index].chapter), ...view.overlays, ...fixed[index]]
  })

  // Title and end cards: side by side in 16:9, stacked in the other formats.
  const titleTop = safe.top + 80
  const foot = overlayOf("footer:title", footer(kit, texts.title.footer, barWidth), left, footTop)
  const title: Overlay[] = [overlayOf("brand", brand(kit, texts.title.brand, width), left, safe.top)]
  if (wide) {
    const words = fitBlock(footTop - titleTop - 60, 0.6, (scale) =>
      titleBlock(kit, texts.title, texts.title.card ? 960 : 1500, scale),
    )
    title.push(overlayOf("title", words, 144, (frame.height - words.height) / 2))
    if (texts.title.card) {
      const list = fitBlock(footTop - titleTop - 60, 0.6, (scale) => titleList(kit, texts.title.card!, 580, scale))
      title.push(overlayOf("title:list", list, frame.width - 144 - 580, (frame.height - list.height) / 2))
    }
  } else {
    const room = footTop - 24 - titleTop
    const both = fitBlock(room, 0.5, (scale) => {
      const stack = new Stack(width, measure).add(titleBlock(kit, texts.title, width, scale))
      if (texts.title.card) stack.gap(44 * scale).add(titleList(kit, texts.title.card, width, scale))
      return stack.done()
    })
    title.push(overlayOf("title", both, left, titleTop + (room - both.height) / 2))
  }
  title.push(foot)

  const interludes = texts.interludes.map((interlude, index): Overlay[] => {
    const block = interludeBlock(kit, interlude, Math.min(width, 930))
    return [
      header,
      ...chips(scene.timeline.interludes[index].chapter),
      overlayOf(`interlude:${index}`, block, left + (width - block.width) / 2, safe.top + (bottom - safe.top - block.height) / 2),
    ]
  })

  const endFoot = overlayOf("footer:end", footer(kit, texts.end.footer, barWidth), left, footTop)
  const endWidth = wide ? 800 : width
  const endRoom = wide ? footTop - titleTop - 40 : (footTop - titleTop) * 0.56
  const words = fitBlock(endRoom, 0.6, (scale) => endBlock(kit, texts.end, endWidth, scale))
  const endY = wide ? (frame.height - words.height) / 2 : footTop - 30 - words.height
  const end = [title[0], overlayOf("end", words, wide ? 144 : left, endY), endFoot]
  const endArea = wide
    ? { x: 1010, y: 130, width: right - 1010, height: footTop - 160 }
    : { x: left, y: titleTop - 10, width, height: endY - titleTop - 10 }
  const all = shownBounds(scene, scene.steps.length - 1)

  return {
    title,
    steps,
    interludes,
    end,
    cameras,
    tours,
    endCamera: centered(all, endArea, Math.min(fitScale(all, endArea, 10), MAX_SCALE)),
    area,
    progress,
    mark,
    nodes: Object.fromEntries(scene.nodes.map((node) => [node.id, nodeLayout(node, kit)])),
    notes: Object.fromEntries(scene.notes.map((note) => [note.id, noteLayout(note, kit)])),
    zones: Object.fromEntries(
      scene.zones.map((zone) => {
        const palette = colors.nodes[zone.color]
        const stack = new Stack(Math.max(zone.box.width - 40, 40), measure)
        stack.text(zone.label, { family: "sans", weight: 600, size: 14 }, palette.text, { maxLines: 1, lineHeight: 1.8 })
        const text = stack.items[0]
        const chipWidth = (text?.type === "text" ? text.width : 0) + 22
        return [
          zone.id,
          [
            { type: "rect" as const, x: 9, y: 9, width: chipWidth, height: 26, radius: 9, fill: palette.fill },
            ...shifted(stack.items, 20, 9.4),
          ],
        ]
      }),
    ),
  }
}
