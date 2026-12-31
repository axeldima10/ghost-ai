import { geometryEdgeOf } from "@/lib/canvas-geometry"
import {
  estimateNoteHeight,
  isComponentNode,
  isNetworkZone,
  isNoteNode,
  isTextNode,
  isZoneNode,
} from "@/lib/canvas-nodes"
import { readHierarchy, sizeOf } from "@/lib/canvas-zones"
import {
  labelPositionPoint,
  layoutEdges,
  outlineOf,
  type EdgeGeometry,
  type GeometryEdge,
  type GeometryNode,
} from "@/lib/edge-geometry"
import {
  pathPoints,
  placeLabelsAround,
  zoneTitleBox,
  type FixedLabel,
  type LabelInput,
} from "@/lib/edge-label-layout"
import { edgeProtocolName } from "@/lib/edge-protocols"
import { edgeArrowheadsOf, edgeStrokeOf } from "@/lib/edge-style"
import { nodeColorOf } from "@/lib/node-colors"
import { seedOf, sketchShapePaths } from "@/lib/sketch-paths"
import { storyTimeline, type Story } from "@/lib/story"
import { technologyName } from "@/lib/technologies"
import { MAX_VIDEO_SECONDS, VIDEO_PRESETS, type VideoFormat, type VideoPresetId } from "@/lib/video/formats"
import type { StoryVideoTexts } from "@/lib/video/texts"
import type {
  Box,
  Point,
  SceneEdge,
  SceneNode,
  SceneNote,
  SceneZone,
  Silhouette,
  VideoColors,
  VideoScene,
  VideoTheme,
} from "@/lib/video/types"
import type { CanvasEdge, CanvasNode, ComponentNode, NodeShape, NoteTone, ZoneKind } from "@/types/canvas"

/**
 * Builds a video's scene from the canvas and its story (spec 49). Pure: no
 * DOM, no React, no clock. Components become cards sized for video text;
 * the connections are routed and labeled by the canvas's own code
 * (`layoutEdges`, `placeLabelsAround`) around those cards.
 */

/** World units per canvas unit: room for 20-unit names between components. */
export const WORLD_SCALE = 1

const CARD = { width: 250, height: 92, minWidth: 140, stackedHeight: 132, stackedBelow: 190 }
const CYLINDER_HEIGHT = 112
const AVATAR = { size: 96, nameRoom: 62, width: 200 }
/** Least room left between two components side by side. */
const NEIGHBOR_GAP = 40
const PILL = { charWidth: 8.4, padding: 22, height: 27 }

export interface SceneInput {
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  story: Story
  texts: StoryVideoTexts
  names: {
    component: (id: string) => string
    zoneKind: (kind: ZoneKind) => string
    noteTone: (tone: NoteTone) => string
  }
  preset: VideoPresetId
  format: VideoFormat
  theme: VideoTheme
  colors: VideoColors
  speed: number
}

function silhouetteOf({ data }: ComponentNode): Silhouette {
  const { shape, kind } = data
  if (shape === "cylinder" || shape === "queue" || shape === "circle") return shape
  // A catalog component is a card; a plain shape keeps its own outline.
  return kind || shape === "rectangle" ? "card" : shape
}

const SKETCH_SHAPES: Record<Silhouette, NodeShape> = {
  card: "rectangle",
  cylinder: "cylinder",
  queue: "queue",
  circle: "circle",
  diamond: "diamond",
  pill: "pill",
  hexagon: "hexagon",
}

function around(center: Point, width: number, height: number): Box {
  return { x: center.x - width / 2, y: center.y - height / 2, width, height }
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export function unionOf(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  }
}

function grow(box: Box, by: number): Box {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 }
}

/** The drawn boxes of the components, narrowed where neighbors are close. */
function componentBoxes(components: readonly ComponentNode[], canvasBox: ReadonlyMap<string, Box>) {
  const wanted = components.map((node) => {
    const own = canvasBox.get(node.id)!
    const silhouette = silhouetteOf(node)
    const isIcon = node.data.display === "icon" && node.data.kind !== undefined
    const plain = !node.data.kind
    const height = silhouette === "cylinder" ? CYLINDER_HEIGHT : CARD.height
    const size = isIcon
      ? { width: CARD.width, height }
      : plain
        ? { width: own.width, height: own.height }
        : { width: Math.max(own.width, CARD.width * 0.8), height: Math.max(own.height, height) }
    return { node, silhouette, isIcon, center: centerOf(own), ...size }
  })
  return wanted.map((item) => {
    if (item.silhouette === "circle" && item.node.data.kind) {
      const box = around(item.center, AVATAR.width, AVATAR.size + AVATAR.nameRoom)
      return {
        ...item,
        box,
        outline: { x: item.center.x - AVATAR.size / 2, y: box.y, width: AVATAR.size, height: AVATAR.size },
        stacked: true,
      }
    }
    let width = item.width
    for (const other of wanted) {
      const dx = Math.abs(other.center.x - item.center.x)
      const dy = Math.abs(other.center.y - item.center.y)
      if (other === item || dx < 60 || dy > (item.height + other.height) / 2 + 8) continue
      width = Math.min(width, Math.max(dx - NEIGHBOR_GAP, CARD.minWidth))
    }
    const narrow = width < CARD.stackedBelow && Boolean(item.node.data.kind)
    const height = narrow && item.isIcon ? CARD.stackedHeight : item.height
    const box = around(item.center, width, height)
    return { ...item, box, outline: box, stacked: narrow && height >= CARD.stackedHeight - 12 }
  })
}

/** A small repeatable random sequence (mulberry32). */
function randomFrom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Two pen strokes along a route, seeded by the connection (spec 36's seed). */
function handDrawn(id: string, points: readonly Point[]): Point[][] {
  const random = randomFrom(seedOf(id))
  const step = 26
  return [0, 1].map(() => {
    const out: Point[] = [points[0]]
    let left = step
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1]
      const to = points[index]
      const length = Math.hypot(to.x - from.x, to.y - from.y)
      let at = left
      while (at < length) {
        out.push({
          x: from.x + ((to.x - from.x) * at) / length + (random() - 0.5) * 2.6,
          y: from.y + ((to.y - from.y) * at) / length + (random() - 0.5) * 2.6,
        })
        at += step
      }
      left = at - length
    }
    const last = points[points.length - 1]
    out.push(last)
    return out
  })
}

/** A geometry edge with the lengths the user set (canvas units) in world units. */
function worldEdge(edge: CanvasEdge): GeometryEdge {
  const geometry = geometryEdgeOf(edge)
  const { bend } = geometry
  if (!bend) return geometry
  return {
    ...geometry,
    bend:
      bend.axis === "xy"
        ? { ...bend, x: bend.x * WORLD_SCALE, y: bend.y * WORLD_SCALE }
        : { ...bend, value: bend.value * WORLD_SCALE },
  }
}

const DASHES = { solid: null, dashed: [10, 7], dotted: [2, 7] } as const

function sceneEdges(
  edges: readonly CanvasEdge[],
  geometry: ReadonlyMap<string, EdgeGeometry>,
  obstacles: readonly Box[],
  sketch: boolean,
): SceneEdge[] {
  const pills = new Map(
    edges.map((edge) => {
      const text = edge.data?.protocol ? edgeProtocolName(edge.data.protocol) : ""
      return [edge.id, { text, width: text ? text.length * PILL.charWidth + PILL.padding : 0 }]
    }),
  )
  const labels: LabelInput[] = []
  const fixed: FixedLabel[] = []
  for (const edge of edges) {
    const route = geometry.get(edge.id)
    if (!route) continue
    const { width } = pills.get(edge.id)!
    const size = { id: edge.id, width, height: PILL.height, pillHeight: PILL.height }
    const position = edge.data?.labelPosition
    if (position && width > 0) {
      const offset = { x: position.offset.x * WORLD_SCALE, y: position.offset.y * WORLD_SCALE }
      fixed.push({ ...size, ...labelPositionPoint(route.points, { at: position.at, offset }) })
    } else {
      labels.push({ ...size, path: route.path })
    }
  }
  const places = placeLabelsAround(labels, fixed, obstacles)
  return edges.flatMap((edge): SceneEdge[] => {
    const route = geometry.get(edge.id)
    if (!route) return []
    const points = pathPoints(route.path, 3)
    if (points.length < 2) return []
    const pill = pills.get(edge.id)!
    const place = places.get(edge.id)
    const dash = DASHES[edgeStrokeOf(edge.data)]
    return [
      {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        points,
        strokes: sketch ? handDrawn(edge.id, points) : [points],
        dash: dash ? [...dash] : null,
        heads: edgeArrowheadsOf(edge.data),
        label: pill.text && place ? { text: pill.text, x: place.x, y: place.y, width: pill.width, height: PILL.height } : null,
      },
    ]
  })
}

export function buildScene(input: SceneInput): VideoScene {
  const { story, texts, names, theme } = input
  const preset = VIDEO_PRESETS[input.preset]
  const sketch = theme === "sketch"
  const timeline = storyTimeline(story, input.speed, MAX_VIDEO_SECONDS[input.format])
  const steps = story.steps.slice(0, timeline.steps.length)
  const last = steps.at(-1)
  if (!last) throw new Error("Nothing to export")

  const inVideo = new Set(last.shown)
  const { absolute, parents } = readHierarchy(input.nodes)
  const shown = input.nodes.filter((node) => inVideo.has(node.id))
  const canvasBox = new Map(
    shown.map((node) => {
      const position = absolute.get(node.id) ?? node.position
      const size = sizeOf(node)
      const height =
        isNoteNode(node) && node.height === undefined && node.measured?.height === undefined
          ? estimateNoteHeight(node.data.text, size.width)
          : size.height
      return [
        node.id,
        {
          x: position.x * WORLD_SCALE,
          y: position.y * WORLD_SCALE,
          width: size.width * WORLD_SCALE,
          height: height * WORLD_SCALE,
        },
      ]
    }),
  )
  const sketched = (id: string, shape: NodeShape, box: Box) =>
    sketch ? sketchShapePaths(id, shape, box.width, box.height) : null

  const nodes = componentBoxes(shown.filter(isComponentNode), canvasBox).map((item): SceneNode => {
    const { node, silhouette, box, outline, stacked } = item
    const { kind, tech, description, color } = node.data
    return {
      id: node.id,
      kind: kind ?? null,
      tech: tech ?? null,
      label: names.component(node.id),
      subtitle: tech ? technologyName(tech) : description?.trim() || null,
      color: nodeColorOf(color),
      box,
      outline,
      silhouette,
      stacked,
      zone: parents.get(node.id) ?? null,
      sketch: sketched(node.id, SKETCH_SHAPES[silhouette], outline),
    }
  })

  const notes = shown.flatMap((node): SceneNote[] => {
    const box = canvasBox.get(node.id)!
    if (isNoteNode(node)) {
      const { text, tone } = node.data
      return [{ id: node.id, text, tone, toneLabel: names.noteTone(tone), box, sketch: sketched(node.id, "rectangle", box) }]
    }
    return isTextNode(node) ? [{ id: node.id, text: node.data.text, tone: null, toneLabel: "", box, sketch: null }] : []
  })

  // Zones hold their members' cards, which may be wider than on the canvas:
  // inner zones first, so an outer one holds the grown inner ones.
  const drawn = new Map<string, Box>([...nodes, ...notes].map((item) => [item.id, item.box]))
  const area = (id: string) => canvasBox.get(id)!.width * canvasBox.get(id)!.height
  const zoneNodes = shown.filter(isZoneNode).sort((a, b) => area(a.id) - area(b.id))
  const zones = zoneNodes
    .map((node): SceneZone => {
      const members = shown.filter((item) => parents.get(item.id) === node.id && drawn.has(item.id))
      const box = unionOf([canvasBox.get(node.id)!, ...members.map((item) => grow(drawn.get(item.id)!, 22))])
      drawn.set(node.id, box)
      return {
        id: node.id,
        label: node.data.label.trim() || names.zoneKind(node.data.zoneKind),
        color: node.data.color,
        box,
        dashed: isNetworkZone(node.data.zoneKind),
        sketch: sketched(node.id, "rectangle", box),
      }
    })
    .reverse()

  const edges = input.edges.filter((edge) => inVideo.has(edge.id))
  const titles = zones.map((zone) => ({ id: zone.id, box: zone.box, title: zoneTitleBox(zone.box, zone.label) }))
  const geometryNodes: GeometryNode[] = [
    ...nodes.map((node) => ({
      id: node.id,
      box: node.box,
      attach: node.outline,
      outline: node.silhouette === "card" ? ("rect" as const) : outlineOf(SKETCH_SHAPES[node.silhouette]),
      obstacle: true,
    })),
    ...notes.map((note) => ({ id: note.id, box: note.box, outline: "rect" as const, obstacle: true })),
    ...titles.map((zone) => ({ ...zone, outline: "rect" as const, obstacle: false })),
  ]
  const obstacles = [...nodes, ...notes].map((item) => item.box).concat(titles.map((zone) => zone.title))

  const minutes = Math.max(1, Math.round(timeline.total / 60))
  return {
    kind: story.kind,
    preset: preset.id,
    format: input.format,
    theme,
    colors: input.colors,
    frame: preset.frame,
    safe: preset.safe,
    speed: input.speed,
    steps,
    timeline,
    zones,
    nodes,
    notes,
    edges: sceneEdges(edges, layoutEdges(geometryNodes, edges.map(worldEdge)), obstacles, sketch),
    texts: {
      brand: texts.brand,
      header: texts.header,
      chapters: texts.chapters,
      title: texts.title(minutes),
      interludes: timeline.interludes.map((interlude) => texts.interlude(interlude.chapter)),
      steps: texts.steps.slice(0, steps.length),
      end: texts.end(timeline.cut),
    },
  }
}
