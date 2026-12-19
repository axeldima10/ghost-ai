import { mutateFlow, type MutableFlow } from "@liveblocks/react-flow/node"
import { jsonSchema, tool, type JSONSchema7 } from "ai"

import { createEdgeId, facingSides, type NodeBox } from "@/lib/canvas-edges"
import {
  EDGE_PROTOCOLS,
  edgeProtocolName,
  edgeProtocolOf,
  storedEdgeProtocol,
} from "@/lib/edge-protocols"
import {
  centerOfBox,
  findFreePosition,
  NODE_GAP,
  normalizeSize,
  topLeftFromCenter,
  type Point,
} from "@/lib/canvas-layout"
import {
  DEFAULT_NOTE_WIDTH,
  estimateNoteHeight,
  isComponentNode,
  isNoteNode,
  isTextNode,
  isZoneNode,
} from "@/lib/canvas-nodes"
import {
  adoptionOf,
  descendantsOf,
  groupIntoZone,
  readHierarchy,
  ungroupZone,
  withPlacement,
  type Hierarchy,
  type Placement,
} from "@/lib/canvas-zones"
import {
  boxesOverlap,
  reviewDesign,
  withLayoutSizes,
  type DesignIssues,
  type TouchedItems,
} from "@/lib/design-review"
import { ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { parseEdgeAnchor } from "@/lib/edge-details"
import { isVagueLabel } from "@/lib/request-label"
import { nodeColorOf } from "@/lib/node-colors"
import { isComponentKind } from "@/lib/node-details"
import {
  COMPONENT_CATALOG,
  COMPONENT_CATEGORIES,
  componentKindName,
  componentKindOf,
} from "@/lib/system-components"
import { findTechnology, technologyName, TECHNOLOGIES } from "@/lib/technologies"
import {
  ARROW_HEADS,
  CANVAS_FONTS,
  COMPONENT_KINDS,
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  DEFAULT_NODE_COLOR,
  DEFAULT_NOTE_TONE,
  EDGE_FLOWS,
  EDGE_ROUTINGS,
  EDGE_SIDES,
  EDGE_STROKES,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  MAX_NODE_DESCRIPTION_LENGTH,
  MAX_NODE_TECH_LENGTH,
  MAX_NOTE_TEXT_LENGTH,
  MAX_ZONE_DEPTH,
  MAX_ZONE_LABEL_LENGTH,
  NODE_COLOR_NAMES,
  NODE_SHAPES,
  NOTE_TONES,
  ZONE_KINDS,
  type ArrowHead,
  type CanvasEdge,
  type CanvasFont,
  type CanvasEdgeData,
  type CanvasNode,
  type ComponentKind,
  type ComponentNode,
  type EdgeAnchor,
  type EdgeFlow,
  type EdgeRouting,
  type EdgeStroke,
  type NodeColor,
  type NodeShape,
  type NoteNode,
  type NoteTone,
  type ZoneKind,
} from "@/types/canvas"

import type { AgentPresence } from "./agent-presence"
import { getTaskLiveblocks } from "./liveblocks-client"

// The canvas actions the design agent can take, as AI SDK tools. Every tool
// validates its input against the canvas schema (allowed shapes, kinds,
// palette colors, sizes, zone kinds, note tones), applies the layout rules
// from `lib/canvas-layout.ts`, and writes to the room through `mutateFlow`,
// the server side of the same `useLiveblocksFlow` storage the editor uses, so
// changes reach every participant live. Tools run one at a time (see the
// task), so each one sees the previous one's result.
//
// Since spec 41 the agent works with components, zones and notes. A node in
// a zone stores a position relative to the zone; the agent always works in
// canvas coordinates, converted here. Like a person dropping a node, a
// component or note placed over a zone goes inside it. Locked nodes (spec
// 39) are off-limits: the tools refuse to move, resize, change, delete or
// group them, but connections to them are allowed.

type CanvasFlow = MutableFlow<CanvasNode, CanvasEdge>

/** Runs `change` on the room's flow as one storage mutation. */
export type FlowWriter = (change: (flow: CanvasFlow) => void) => Promise<void>

/** The Liveblocks writer for a room: the `flow` storage key, as the editor uses. */
function roomWriter(roomId: string): FlowWriter {
  return (change) =>
    mutateFlow<CanvasNode, CanvasEdge>({ client: getTaskLiveblocks(), roomId }, change)
}

/** A component by ID; undefined for a missing ID or another node type. */
function componentOf(flow: CanvasFlow, id: string): ComponentNode | undefined {
  const node = flow.getNode(id)
  return node && isComponentNode(node) ? node : undefined
}

function isLocked(node: CanvasNode): boolean {
  return isComponentNode(node) && node.data.locked === true
}

function lockedRefusal(id: string): ToolOutcome {
  return refused(
    `"${id}" is locked by someone on the team: leave it as it is. You may still connect edges to it.`,
  )
}

/** The hierarchy of the flow's nodes, notes sized from their text. */
function hierarchyOf(flow: CanvasFlow): Hierarchy<CanvasNode> {
  return readHierarchy(withLayoutSizes(flow.nodes))
}

/** A node's box in canvas coordinates (a note's height estimated from its text). */
function absoluteBox(hierarchy: Hierarchy<CanvasNode>, id: string): NodeBox & { width: number; height: number } {
  const node = hierarchy.byId.get(id)
  return {
    position: hierarchy.absolute.get(id) ?? node?.position ?? { x: 0, y: 0 },
    width: node?.width ?? 0,
    height: node?.height ?? 0,
  }
}

/** Every node but zones (which components may sit in), in canvas coordinates. */
function obstacles(hierarchy: Hierarchy<CanvasNode>, exceptId?: string): NodeBox[] {
  return [...hierarchy.byId.values()]
    .filter((node) => !isZoneNode(node) && node.id !== exceptId)
    .map((node) => absoluteBox(hierarchy, node.id))
}

/** The stored position for a node whose top-left goes to `point` (canvas coordinates). */
function storedPosition(hierarchy: Hierarchy<CanvasNode>, node: CanvasNode, point: Point): Point {
  const parentId = hierarchy.parents.get(node.id)
  const origin = parentId ? hierarchy.absolute.get(parentId) : undefined
  return origin ? { x: point.x - origin.x, y: point.y - origin.y } : point
}

/** Moves a node into (or out of) a zone without moving it on screen. */
function applyPlacement(flow: CanvasFlow, placement: Placement): void {
  flow.updateNode(placement.id, (node) => withPlacement(node, placement))
}

/**
 * Puts a node in the zone under its center, or takes it out of the zone it
 * left, as dropping it there would (spec 40). Returns the zone it ends in.
 */
function adopt(flow: CanvasFlow, id: string): string | null {
  const hierarchy = hierarchyOf(flow)
  const placement = adoptionOf(hierarchy, id)
  if (placement) applyPlacement(flow, placement)
  return placement ? placement.parentId : hierarchy.parents.get(id) ?? null
}

/** `prefix-1`, `prefix-2`… : the first ID not on the canvas. */
function freeId(flow: CanvasFlow, prefix: string): string {
  for (let index = 1; ; index++) {
    const id = `${prefix}-${index}`
    if (!flow.getNode(id)) return id
  }
}

// Nodes store palette names; legacy fill hexes still in a room are read as
// their name (`nodeColorOf`) and replaced by a name on update.
const COLOR_NAMES: readonly NodeColor[] = NODE_COLOR_NAMES

const MAX_LABEL_LENGTH = 60
const NODE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/

/** Most nodes one zone can be drawn around in one call. */
const MAX_ZONE_MEMBERS = 40

/** Counts of what a run changed, for status messages and the run output. */
export interface DesignTally {
  nodesAdded: number
  nodesUpdated: number
  nodesDeleted: number
  edgesAdded: number
  edgesUpdated: number
  edgesDeleted: number
  zonesAdded: number
  notesAdded: number
}

export function createTally(): DesignTally {
  return {
    nodesAdded: 0,
    nodesUpdated: 0,
    nodesDeleted: 0,
    edgesAdded: 0,
    edgesUpdated: 0,
    edgesDeleted: 0,
    zonesAdded: 0,
    notesAdded: 0,
  }
}

/** IDs of what a run added or changed, for the final review. */
export interface RunChanges extends TouchedItems {
  nodes: Set<string>
  edges: Set<string>
}

export function createRunChanges(): RunChanges {
  return { nodes: new Set(), edges: new Set() }
}

/** What a tool reports back to the model. */
interface ToolOutcome {
  ok: boolean
  message: string
}

const done = (message: string): ToolOutcome => ({ ok: true, message })
const refused = (message: string): ToolOutcome => ({ ok: false, message })

// ---------------------------------------------------------------------------
// Input parsing. The JSON schemas tell the model what to send; these parsers
// check what it actually sent before anything touches the canvas. A parse
// error goes back to the model as a tool error, so it can correct the call.

type Fields = Record<string, unknown>

function readString(
  fields: Fields,
  key: string,
  maxLength: number,
): string | undefined {
  const value = fields[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== "string") throw new Error(`"${key}" must be a string`)
  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    throw new Error(`"${key}" must be at most ${maxLength} characters`)
  }
  return trimmed
}

function requireString(fields: Fields, key: string, maxLength: number): string {
  const value = readString(fields, key, maxLength)
  if (!value) throw new Error(`"${key}" is required`)
  return value
}

function readNumber(fields: Fields, key: string): number | undefined {
  const value = fields[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`"${key}" must be a finite number`)
  }
  return value
}

function requireNumber(fields: Fields, key: string): number {
  const value = readNumber(fields, key)
  if (value === undefined) throw new Error(`"${key}" is required`)
  return value
}

function readEnum<T extends string>(
  fields: Fields,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const value = readString(fields, key, 32)
  if (value === undefined || value === "") return undefined
  const normalized = value.toLowerCase()
  if (!(allowed as readonly string[]).includes(normalized)) {
    throw new Error(`"${key}" must be one of: ${allowed.join(", ")}`)
  }
  return normalized as T
}

function requireEnum<T extends string>(fields: Fields, key: string, allowed: readonly T[]): T {
  const value = readEnum(fields, key, allowed)
  if (!value) throw new Error(`"${key}" is required, one of: ${allowed.join(", ")}`)
  return value
}

function readNodeId(fields: Fields, key: string): string {
  const id = requireString(fields, key, 48).toLowerCase()
  if (!NODE_ID_PATTERN.test(id)) {
    throw new Error(`"${key}" may only use lowercase letters, digits and hyphens`)
  }
  return id
}

function requireIdList(fields: Fields, key: string, max: number): string[] {
  const value = fields[key]
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`"${key}" must be a non-empty list of node IDs`)
  }
  if (value.length > max) throw new Error(`"${key}" may list at most ${max} node IDs`)
  const ids = value.map((item) => {
    if (typeof item !== "string" || !item.trim()) {
      throw new Error(`"${key}" must only hold node IDs (strings)`)
    }
    return item.trim()
  })
  return [...new Set(ids)]
}

/** A JSON-schema tool input whose values are checked by `parse`. */
function input<T>(schema: JSONSchema7, parse: (fields: Fields) => T) {
  return jsonSchema<T>(schema, {
    validate(value) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return { success: false, error: new Error("Input must be an object") }
      }
      try {
        return { success: true, value: parse(value as Fields) }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error : new Error(String(error)),
        }
      }
    },
  })
}

// ---------------------------------------------------------------------------
// The catalogs, as the model reads them in the tool descriptions.

/** "clients: web-app, mobile-app…; edge: dns, cdn…" */
const KINDS_BY_CATEGORY = COMPONENT_CATEGORIES.map(
  (category) =>
    `${category}: ${COMPONENT_CATALOG.filter((kind) => kind.category === category)
      .map((kind) => kind.id)
      .join(", ")}`,
).join("; ")

/** "PostgreSQL (sql-database), Redis (cache)…" */
const TECHNOLOGY_LIST = TECHNOLOGIES.map((tech) => `${tech.name} (${tech.kind})`).join(", ")

const EDGE_PROTOCOLS_LIST = EDGE_PROTOCOLS.map((preset) => preset.name).join(", ")

const idProperty: JSONSchema7 = { type: "string", description: "ID of an existing node." }
const shapeProperty: JSONSchema7 = {
  type: "string",
  enum: [...NODE_SHAPES],
  description:
    "Optional when kind is set (the kind's standard shape is used). rectangle: general component; pill: service or process; cylinder: database or storage; queue: message queue or stream; hexagon: external system or boundary; diamond: decision or gateway; circle: event, user or endpoint.",
}
const kindProperty: JSONSchema7 = {
  type: "string",
  enum: [...COMPONENT_KINDS],
  description: `What the component is. Set it on every system component: it gives the node its standard shape, color, size and icon. Catalog kinds by category: ${KINDS_BY_CATEGORY}.`,
}
const techProperty: JSONSchema7 = {
  type: "string",
  description: `Optional technology implementing the component, as its product name, at most ${MAX_NODE_TECH_LENGTH} characters. Shown under the label. Catalog technologies, with their kind: ${TECHNOLOGY_LIST}. Another product name is allowed.`,
}
const descriptionProperty: JSONSchema7 = {
  type: "string",
  description: `Optional one line of detail ("TTL 10 s", "topic: orders"), at most ${MAX_NODE_DESCRIPTION_LENGTH} characters. Shown under the label when there is no tech.`,
}
const colorProperty: JSONSchema7 = {
  type: "string",
  enum: [...COLOR_NAMES],
  description: "Palette color name. Use one color per kind of component.",
}
const labelProperty: JSONSchema7 = {
  type: "string",
  description: `Short component name, at most ${MAX_LABEL_LENGTH} characters.`,
}
const edgeLabelProperty: JSONSchema7 = {
  type: "string",
  description:
    "The concrete request or message that travels, in its protocol's own words, never translated: \"POST /api/links\", \"ReserveRange\", \"INSERT links\", \"GET url:{code}\", \"OrderPlaced\", \"message.send\". Two at most, joined with \" · \". Never a loose verb (\"reads\", \"calls the API\"), and not the protocol, which has its own field.",
}
const flowProperty: JSONSchema7 = {
  type: "string",
  enum: [...EDGE_FLOWS],
  description:
    "How the components talk. sync: request waiting for a response (solid line); async: fire and forget, through a queue or webhook (dashed); stream: continuous events (dashed, animated); replication: data copied between stores (dotted, two heads); dependency: uses or depends on (dotted). Defaults to the protocol's usual flow.",
}
const protocolProperty: JSONSchema7 = {
  type: "string",
  description: `Protocol, at most ${MAX_EDGE_PROTOCOL_LENGTH} characters: a preset (${EDGE_PROTOCOLS_LIST}) or another short name.`,
}
const edgeNoteProperty: JSONSchema7 = {
  type: "string",
  description: `What the request means, in the user's language ("creates a short link"), or a figure or condition ("≈ 12 ms", "only on a miss"), at most ${MAX_EDGE_NOTE_LENGTH} characters.`,
}
const routingProperty: JSONSchema7 = {
  type: "string",
  enum: [...EDGE_ROUTINGS],
  description: "Optional path style; elbow (right angles) by default.",
}
const strokeProperty: JSONSchema7 = {
  type: "string",
  enum: [...EDGE_STROKES],
  description: "Optional stroke; leave it out so the flow decides.",
}
const arrowheadsProperty: JSONSchema7 = {
  type: "object",
  description:
    "Optional heads at each end; the flow decides when left out. { \"start\": \"arrow\", \"end\": \"arrow\" } shows request/response.",
  properties: {
    start: { type: "string", enum: [...ARROW_HEADS], description: "Head at the source end." },
    end: { type: "string", enum: [...ARROW_HEADS], description: "Head at the target end." },
  },
}
function anchorProperty(end: "source" | "target"): JSONSchema7 {
  return {
    anyOf: [
      { type: "string", enum: ["auto"] },
      {
        type: "object",
        properties: {
          side: { type: "string", enum: [...EDGE_SIDES] },
          at: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["side", "at"],
      },
    ],
    description: `Optional, rarely needed: where the arrow attaches on the ${end} component, as { "side": "top" | "right" | "bottom" | "left", "at": 0–1 along that side, 0.5 = middle }, or "auto". Leave it out: ends are automatic by default, face the other component and spread along a shared side so arrows never overlap. Set it only to separate lines the automatic layout can't.`,
  }
}
const fontProperty: JSONSchema7 = {
  type: "string",
  enum: [...CANVAS_FONTS],
  description: "Optional font: hand (hand-drawn), normal or code. Leave it out so the canvas style decides.",
}

/**
 * A technology as stored: the catalog ID when the text names a catalog
 * product ("PostgreSQL" → `postgresql`), else the text itself.
 */
function storedTech(text: string): string {
  return findTechnology(text)?.id ?? text
}

/**
 * The kind of a new component: the one given, else the kind of its catalog
 * technology, else none (a plain shape).
 */
function kindFor(kind: ComponentKind | undefined, tech: string | undefined) {
  if (kind) return kind
  if (!tech) return undefined
  return findTechnology(tech)?.kind
}

// ---------------------------------------------------------------------------
// Edges

interface EdgeFields {
  label?: string
  flow?: EdgeFlow
  /** "" clears it. */
  protocol?: string
  /** "" clears it. */
  note?: string
  routing?: EdgeRouting
  stroke?: EdgeStroke
  arrowheads?: { start?: ArrowHead; end?: ArrowHead }
  /** null makes the end automatic again. */
  sourceAnchor?: EdgeAnchor | null
  targetAnchor?: EdgeAnchor | null
  font?: CanvasFont
}

function readAnchor(fields: Fields, key: "sourceAnchor" | "targetAnchor"): EdgeAnchor | null | undefined {
  const value = fields[key]
  if (value === undefined) return undefined
  if (value === null || value === "auto") return null
  const anchor = parseEdgeAnchor(value)
  if (!anchor) {
    throw new Error(`"${key}" must be "auto" or { "side": "${EDGE_SIDES.join('" | "')}", "at": a number from 0 to 1 }`)
  }
  return anchor
}

function readArrowheads(fields: Fields): EdgeFields["arrowheads"] {
  const value = fields.arrowheads
  if (value === undefined || value === null) return undefined
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error('"arrowheads" must be an object such as { "start": "none", "end": "arrow" }')
  }
  const start = readEnum<ArrowHead>(value as Fields, "start", ARROW_HEADS)
  const end = readEnum<ArrowHead>(value as Fields, "end", ARROW_HEADS)
  return start || end ? { start, end } : undefined
}

function readEdgeFields(fields: Fields): EdgeFields {
  const protocol = readString(fields, "protocol", MAX_EDGE_PROTOCOL_LENGTH)
  return {
    label: readString(fields, "label", MAX_LABEL_LENGTH),
    flow: readEnum<EdgeFlow>(fields, "flow", EDGE_FLOWS),
    protocol: protocol === undefined ? undefined : protocol && storedEdgeProtocol(protocol),
    note: readString(fields, "note", MAX_EDGE_NOTE_LENGTH),
    routing: readEnum<EdgeRouting>(fields, "routing", EDGE_ROUTINGS),
    stroke: readEnum<EdgeStroke>(fields, "stroke", EDGE_STROKES),
    arrowheads: readArrowheads(fields),
    sourceAnchor: readAnchor(fields, "sourceAnchor"),
    targetAnchor: readAnchor(fields, "targetAnchor"),
    font: readEnum<CanvasFont>(fields, "font", CANVAS_FONTS),
  }
}

function hasEdgeFields(edge: EdgeFields): boolean {
  return Object.values(edge).some((value) => value !== undefined)
}

/**
 * The data of a new edge: only the fields given, with the flow defaulting to
 * the protocol preset's usual flow (Kafka → stream). No routing means elbow.
 */
function newEdgeData(args: EdgeFields): CanvasEdgeData {
  const flow =
    args.flow ?? (args.protocol ? edgeProtocolOf(args.protocol)?.defaultFlow : undefined)
  return {
    label: args.label ?? "",
    ...(flow && { flow }),
    ...(args.protocol && { protocol: args.protocol }),
    ...(args.note && { note: args.note }),
    ...(args.routing && { routing: args.routing }),
    ...(args.stroke && { stroke: args.stroke }),
    ...(args.arrowheads && {
      arrowheads: {
        start: args.arrowheads.start ?? "none",
        end: args.arrowheads.end ?? "arrow",
      },
    }),
    ...(args.sourceAnchor && { sourceAnchor: args.sourceAnchor }),
    ...(args.targetAnchor && { targetAnchor: args.targetAnchor }),
    ...(args.font && { font: args.font }),
  }
}

/** The data change for an existing edge: only the fields given. */
function edgeDataUpdate(existing: CanvasEdge, args: EdgeFields): Partial<CanvasEdgeData> {
  const current = existing.data?.arrowheads
  // A protocol preset sets its usual flow when the edge has none.
  const nextFlow =
    args.flow ??
    (existing.data?.flow
      ? undefined
      : args.protocol
        ? edgeProtocolOf(args.protocol)?.defaultFlow
        : undefined)
  return {
    ...(args.label !== undefined && { label: args.label }),
    ...(nextFlow && { flow: nextFlow }),
    // `undefined` deletes the field (Liveblocks' reconcile).
    ...(args.protocol !== undefined && { protocol: args.protocol || undefined }),
    ...(args.note !== undefined && { note: args.note || undefined }),
    ...(args.routing && { routing: args.routing }),
    ...(args.stroke && { stroke: args.stroke }),
    ...(args.arrowheads && {
      arrowheads: {
        start: args.arrowheads.start ?? current?.start ?? "none",
        end: args.arrowheads.end ?? current?.end ?? "arrow",
      },
    }),
    // null: the end becomes automatic again.
    ...(args.sourceAnchor !== undefined && { sourceAnchor: args.sourceAnchor ?? undefined }),
    ...(args.targetAnchor !== undefined && { targetAnchor: args.targetAnchor ?? undefined }),
    ...(args.font && { font: args.font }),
  }
}

/** An edge's flow, protocol, note and drawing fields, for the prompt. */
function describeEdgeDetails(data: CanvasEdgeData | undefined): string {
  if (!data) return ""
  return [
    ...(data.flow ? [`flow ${data.flow}`] : []),
    ...(data.protocol ? [`protocol "${edgeProtocolName(data.protocol)}"`] : []),
    ...(data.note ? [`note "${data.note}"`] : []),
    ...(data.routing ? [`routing ${data.routing}`] : []),
    ...(data.stroke ? [`stroke ${data.stroke}`] : []),
    ...(data.arrowheads
      ? [`arrowheads ${data.arrowheads.start} → ${data.arrowheads.end}`]
      : []),
    ...(data.sourceAnchor ? [`source end ${data.sourceAnchor.side} ${data.sourceAnchor.at}`] : []),
    ...(data.targetAnchor ? [`target end ${data.targetAnchor.side} ${data.targetAnchor.at}`] : []),
    ...(data.bend ? ["path shaped by the user"] : []),
    ...(data.labelPosition ? ["label placed by the user"] : []),
    ...(data.font ? [`font ${data.font}`] : []),
  ].join(", ")
}

/**
 * Re-points every edge attached to `nodeId` at the sides facing its other
 * end. Only edges with stored handles (made before spec 50): automatic ends
 * follow the nodes by themselves.
 */
function refreshEdgeHandles(flow: CanvasFlow, nodeId: string): void {
  const hierarchy = hierarchyOf(flow)
  for (const edge of flow.edges) {
    if (edge.source !== nodeId && edge.target !== nodeId) continue
    if (!edge.sourceHandle && !edge.targetHandle) continue
    if (!componentOf(flow, edge.source) || !componentOf(flow, edge.target)) continue
    const [sourceHandle, targetHandle] = facingSides(
      absoluteBox(hierarchy, edge.source),
      absoluteBox(hierarchy, edge.target),
    )
    if (edge.sourceHandle !== sourceHandle || edge.targetHandle !== targetHandle) {
      flow.updateEdge(edge.id, { sourceHandle, targetHandle })
    }
  }
}

function findEdge(
  flow: CanvasFlow,
  selector: { id?: string; source?: string; target?: string },
): CanvasEdge | undefined {
  return selector.id
    ? flow.getEdge(selector.id)
    : flow.edges.find(
        (edge) => edge.source === selector.source && edge.target === selector.target,
      )
}

function readEdgeSelector(fields: Fields) {
  const selector = {
    id: readString(fields, "id", 128),
    source: readString(fields, "source", 128),
    target: readString(fields, "target", 128),
  }
  if (!selector.id && !(selector.source && selector.target)) {
    throw new Error("Give the edge id, or both source and target")
  }
  return selector
}

// ---------------------------------------------------------------------------
// The canvas as the model reads it

function rounded(point: Point): string {
  return `(${Math.round(point.x)}, ${Math.round(point.y)})`
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

/**
 * A short text description of the canvas, for the model's prompt: every
 * component (kind, tech, detail, shape, color, center, size, zone, locked),
 * zone (kind, title, bounds, outer zone), note, free text and edge, in canvas
 * coordinates.
 */
export function describeCanvas(
  allNodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): string {
  if (allNodes.length === 0) return "The canvas is empty."
  const hierarchy = readHierarchy(withLayoutSizes(allNodes))
  const box = (id: string) => absoluteBox(hierarchy, id)
  const inZone = (id: string) => {
    const parent = hierarchy.parents.get(id)
    return parent ? `, in zone "${parent}"` : ""
  }

  const components = allNodes.filter(isComponentNode)
  const zones = allNodes.filter(isZoneNode)
  const notes = allNodes.filter(isNoteNode)
  const texts = allNodes.filter(isTextNode)

  const componentLines = components.map((node) => {
    const { kind, tech, description } = node.data
    const details = [
      ...(isComponentKind(kind) ? [`kind ${kind}`] : []),
      ...(tech ? [`tech "${technologyName(tech)}"`] : []),
      ...(description ? [`detail "${description}"`] : []),
      node.data.shape,
      nodeColorOf(node.data.color),
    ]
    const label =
      node.data.label || (isComponentKind(kind) ? `(unnamed ${componentKindName(kind)})` : "")
    const { width, height } = box(node.id)
    return `- id "${node.id}": "${label}" (${details.join(", ")}), center ${rounded(centerOfBox(box(node.id)))}, size ${width}×${height}${inZone(node.id)}${node.data.locked ? ", LOCKED" : ""}`
  })
  const zoneLines = zones.map((zone) => {
    const { position, width, height } = box(zone.id)
    return `- id "${zone.id}": "${zone.data.label}" (${zone.data.zoneKind}), from ${rounded(position)} to ${rounded({ x: position.x + width, y: position.y + height })}${inZone(zone.id)}`
  })
  const noteLines = notes.map(
    (note) =>
      `- id "${note.id}": ${note.data.tone} "${oneLine(note.data.text)}", center ${rounded(centerOfBox(box(note.id)))}${inZone(note.id)}`,
  )
  const textLines = texts.map(
    (text) => `- id "${text.id}": "${oneLine(text.data.text)}", at ${rounded(box(text.id).position)}`,
  )
  const edgeLines = edges.map((edge) => {
    const details = describeEdgeDetails(edge.data)
    return `- id "${edge.id}": "${edge.source}" → "${edge.target}"${edge.data?.label ? ` ("${edge.data.label}")` : ""}${details ? ` (${details})` : ""}`
  })
  return [
    `Components (${components.length}):`,
    ...(componentLines.length > 0 ? componentLines : ["- none"]),
    ...(zoneLines.length > 0 ? [`Zones (${zones.length}):`, ...zoneLines] : []),
    ...(noteLines.length > 0 ? [`Notes (${notes.length}):`, ...noteLines] : []),
    ...(textLines.length > 0 ? [`Free texts (${texts.length}):`, ...textLines] : []),
    `Edges (${edges.length}):`,
    ...(edgeLines.length > 0 ? edgeLines : ["- none"]),
  ].join("\n")
}

/** Reads the room's current nodes and edges without changing anything. */
export async function readCanvas(
  roomId: string,
  write: FlowWriter = roomWriter(roomId),
): Promise<{ nodes: CanvasNode[]; edges: CanvasEdge[] }> {
  let snapshot = { nodes: [] as CanvasNode[], edges: [] as CanvasEdge[] }
  await write((flow) => {
    snapshot = { nodes: [...flow.nodes], edges: [...flow.edges] }
  })
  return snapshot
}

/** What the final review fixed and what it left. */
export interface DesignReviewOutcome {
  fixed: { overlaps: number; zonesGrown: number }
  issues: DesignIssues
  details: string[]
}

/**
 * The final pass after the model is done (`reviewDesign`): moves the
 * overlapping items the run placed, grows zones around what they hold, and
 * counts what is left (unlabeled connections, overlaps, zone conflicts).
 */
export async function applyDesignReview(
  roomId: string,
  touched: TouchedItems,
  write: FlowWriter = roomWriter(roomId),
): Promise<DesignReviewOutcome> {
  let outcome: DesignReviewOutcome = {
    fixed: { overlaps: 0, zonesGrown: 0 },
    issues: { unlabeledEdges: 0, vagueLabels: 0, overlaps: 0, zoneConflicts: 0, overlappingLines: 0 },
    details: [],
  }
  await write((flow) => {
    const review = reviewDesign(flow.nodes, flow.edges, touched)
    const fixed = new Map(review.nodes.map((node) => [node.id, node]))
    for (const id of review.changed) {
      const node = fixed.get(id)
      if (!node) continue
      flow.updateNode(id, {
        position: node.position,
        // Only zones grow; a note's height is never stored.
        ...(isZoneNode(node) && { width: node.width, height: node.height }),
      })
    }
    for (const id of review.moved) refreshEdgeHandles(flow, id)
    outcome = { fixed: review.fixed, issues: review.issues, details: review.details }
  })
  return outcome
}

// ---------------------------------------------------------------------------
// Tools

interface CanvasToolsOptions {
  roomId: string
  presence: Pick<AgentPresence, "moveTo">
  tally: DesignTally
  /** What the run added or changed, filled in as the tools run. */
  changes: RunChanges
  /** Where the tools write; the room's Liveblocks storage by default. */
  write?: FlowWriter
}

export function createCanvasTools({
  roomId,
  presence,
  tally,
  changes,
  write = roomWriter(roomId),
}: CanvasToolsOptions) {
  /**
   * Applies `change` to the room in one storage mutation, then moves the
   * agent's cursor to the point the change returns (if any).
   */
  async function edit(
    change: (flow: CanvasFlow) => { outcome: ToolOutcome; focus?: Point },
  ): Promise<ToolOutcome> {
    let result: { outcome: ToolOutcome; focus?: Point } = {
      outcome: refused("The change was not applied."),
    }
    await write((flow) => {
      result = change(flow)
    })
    if (result.focus) await presence.moveTo(result.focus)
    return result.outcome
  }

  const inZoneText = (zone: string | null) => (zone ? ` inside zone "${zone}"` : "")

  return {
    addNode: tool({
      description:
        "Add a component to the canvas, centered on (x, y). Overlapping positions are moved to the nearest free grid cell. A component placed inside a zone's area goes into that zone.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: {
              type: "string",
              description:
                "New unique node ID: lowercase letters, digits and hyphens, e.g. \"orders-db\". Use it to connect edges.",
            },
            label: labelProperty,
            kind: kindProperty,
            tech: techProperty,
            description: descriptionProperty,
            shape: shapeProperty,
            color: { ...colorProperty, description: "Palette color name; optional when kind is set (the kind's color is used)." },
            x: { type: "number", description: "Center x, in canvas units." },
            y: { type: "number", description: "Center y, in canvas units." },
            width: { type: "number", description: "Optional width; omit for the default size." },
            height: { type: "number", description: "Optional height; omit for the default size." },
          },
          required: ["id", "label", "x", "y"],
        },
        (fields) => {
          const id = readNodeId(fields, "id")
          const tech = readString(fields, "tech", MAX_NODE_TECH_LENGTH) || undefined
          const kind = kindFor(readEnum<ComponentKind>(fields, "kind", COMPONENT_KINDS), tech)
          const definition = kind ? componentKindOf(kind) : undefined
          const shape = readEnum<NodeShape>(fields, "shape", NODE_SHAPES) ?? definition?.shape
          const color = readEnum<NodeColor>(fields, "color", COLOR_NAMES) ?? definition?.color
          if (!shape) throw new Error('"shape" is required when no kind is given')
          if (!color) throw new Error('"color" is required when no kind is given')
          // A component with its kind's own shape is drawn as its icon.
          const defaultSize = definition?.shape === shape ? ICON_NODE_SIZE : undefined
          return {
            id,
            label: requireString(fields, "label", MAX_LABEL_LENGTH),
            kind,
            tech: tech && storedTech(tech),
            description:
              readString(fields, "description", MAX_NODE_DESCRIPTION_LENGTH) || undefined,
            shape,
            color,
            x: requireNumber(fields, "x"),
            y: requireNumber(fields, "y"),
            display: defaultSize && ("icon" as const),
            width: readNumber(fields, "width") ?? defaultSize?.width,
            height: readNumber(fields, "height") ?? defaultSize?.height,
          }
        },
      ),
      execute: (args) =>
        edit((flow) => {
          if (flow.getNode(args.id)) {
            return { outcome: refused(`A node with id "${args.id}" already exists; pick another id.`) }
          }
          // The icon's size is not on the snapping grid: kept as it is.
          const size =
            args.display && args.width === ICON_NODE_SIZE.width && args.height === ICON_NODE_SIZE.height
              ? ICON_NODE_SIZE
              : normalizeSize(args.shape, args.width, args.height)
          const position = findFreePosition(
            topLeftFromCenter({ x: args.x, y: args.y }, size),
            size,
            obstacles(hierarchyOf(flow)),
          )
          const node: CanvasNode = {
            id: args.id,
            type: CANVAS_NODE_TYPE,
            position,
            ...size,
            data: {
              label: args.label,
              color: args.color,
              shape: args.shape,
              ...(args.kind && { kind: args.kind }),
              ...(args.tech && { tech: args.tech }),
              ...(args.description && { description: args.description }),
              ...(args.display && { display: args.display }),
            },
          }
          flow.addNode(node)
          const zone = adopt(flow, node.id)
          tally.nodesAdded += 1
          changes.nodes.add(node.id)
          const center = centerOfBox({ position, ...size })
          return {
            outcome: done(`Added "${args.id}" centered at (${center.x}, ${center.y})${inZoneText(zone)}.`),
            focus: center,
          }
        }),
    }),

    moveNode: tool({
      description:
        "Move an existing component, note or zone so it is centered on (x, y). Components and notes go to the nearest free grid cell and join or leave zones like a dropped item; moving a zone moves everything inside it. Locked components cannot move.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: idProperty,
            x: { type: "number", description: "New center x." },
            y: { type: "number", description: "New center y." },
          },
          required: ["id", "x", "y"],
        },
        (fields) => ({
          id: requireString(fields, "id", 128),
          x: requireNumber(fields, "x"),
          y: requireNumber(fields, "y"),
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          if (isLocked(node)) return { outcome: lockedRefusal(node.id) }
          const hierarchy = hierarchyOf(flow)
          const { width, height } = absoluteBox(hierarchy, node.id)
          const size = { width, height }

          if (isZoneNode(node)) {
            const inside = descendantsOf(hierarchy, node.id)
            // Moving a zone moves everything in it, so a locked item pins it.
            const pinned = [...inside].find((id) => {
              const item = hierarchy.byId.get(id)
              return item !== undefined && isLocked(item)
            })
            if (pinned) {
              return {
                outcome: refused(
                  `Zone "${node.id}" holds "${pinned}", which is locked by someone on the team, so the zone cannot move.`,
                ),
              }
            }
            const position = topLeftFromCenter({ x: args.x, y: args.y }, size)
            flow.updateNode(node.id, { position: storedPosition(hierarchy, node, position) })
            for (const id of inside) {
              refreshEdgeHandles(flow, id)
              changes.nodes.add(id)
            }
            tally.nodesUpdated += 1
            changes.nodes.add(node.id)
            const center = centerOfBox({ position, ...size })
            return {
              outcome: done(`Moved zone "${node.id}" and its ${inside.size} item(s) to center (${center.x}, ${center.y}).`),
              focus: center,
            }
          }

          const position = findFreePosition(
            topLeftFromCenter({ x: args.x, y: args.y }, size),
            size,
            obstacles(hierarchy, node.id),
          )
          flow.updateNode(node.id, { position: storedPosition(hierarchy, node, position) })
          const zone = adopt(flow, node.id)
          refreshEdgeHandles(flow, node.id)
          tally.nodesUpdated += 1
          changes.nodes.add(node.id)
          const center = centerOfBox({ position, ...size })
          return {
            outcome: done(`Moved "${node.id}" to center (${center.x}, ${center.y})${inZoneText(zone)}.`),
            focus: center,
          }
        }),
    }),

    resizeNode: tool({
      description: "Resize an existing component, keeping its center in place.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: idProperty,
            width: { type: "number", description: "New width (60 to 480)." },
            height: { type: "number", description: "New height (40 to 320)." },
          },
          required: ["id", "width", "height"],
        },
        (fields) => ({
          id: requireString(fields, "id", 128),
          width: requireNumber(fields, "width"),
          height: requireNumber(fields, "height"),
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          const node = componentOf(flow, args.id)
          if (!node) return { outcome: refused(`No component with id "${args.id}".`) }
          if (isLocked(node)) return { outcome: lockedRefusal(node.id) }
          const hierarchy = hierarchyOf(flow)
          const size = normalizeSize(node.data.shape, args.width, args.height)
          const center = centerOfBox(absoluteBox(hierarchy, node.id))
          flow.updateNode(node.id, {
            position: storedPosition(hierarchy, node, topLeftFromCenter(center, size)),
            ...size,
          })
          refreshEdgeHandles(flow, node.id)
          tally.nodesUpdated += 1
          changes.nodes.add(node.id)
          return {
            outcome: done(`Resized "${node.id}" to ${size.width}×${size.height}.`),
            focus: center,
          }
        }),
    }),

    updateNode: tool({
      description:
        "Change an existing component's label, kind, tech, description, color, shape and/or font. An empty tech or description removes it. Changing the kind alone keeps the node's shape and color. Locked components cannot change.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: idProperty,
            label: labelProperty,
            kind: kindProperty,
            tech: techProperty,
            description: descriptionProperty,
            color: colorProperty,
            shape: shapeProperty,
            font: fontProperty,
          },
          required: ["id"],
        },
        (fields) => {
          const tech = readString(fields, "tech", MAX_NODE_TECH_LENGTH)
          const update = {
            id: requireString(fields, "id", 128),
            label: readString(fields, "label", MAX_LABEL_LENGTH),
            kind: readEnum<ComponentKind>(fields, "kind", COMPONENT_KINDS),
            // "" clears the field.
            tech: tech === undefined ? undefined : tech && storedTech(tech),
            description: readString(fields, "description", MAX_NODE_DESCRIPTION_LENGTH),
            color: readEnum<NodeColor>(fields, "color", COLOR_NAMES),
            shape: readEnum<NodeShape>(fields, "shape", NODE_SHAPES),
            font: readEnum<CanvasFont>(fields, "font", CANVAS_FONTS),
          }
          if (
            update.label === undefined &&
            !update.kind &&
            update.tech === undefined &&
            update.description === undefined &&
            !update.color &&
            !update.shape &&
            !update.font
          ) {
            throw new Error("Give at least one of label, kind, tech, description, color, shape or font")
          }
          return update
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const node = componentOf(flow, args.id)
          if (!node) return { outcome: refused(`No component with id "${args.id}".`) }
          if (isLocked(node)) return { outcome: lockedRefusal(node.id) }
          flow.updateNodeData(node.id, {
            ...(args.label !== undefined && { label: args.label }),
            ...(args.kind && { kind: args.kind }),
            ...(args.tech !== undefined && { tech: args.tech || undefined }),
            ...(args.description !== undefined && {
              description: args.description || undefined,
            }),
            ...(args.color && { color: args.color }),
            ...(args.shape && { shape: args.shape }),
            ...(args.font && { font: args.font }),
          })
          tally.nodesUpdated += 1
          // Not added to `changes.nodes`: the final review may move what the
          // run placed, and a metadata edit leaves the node where it was.
          return {
            outcome: done(`Updated "${node.id}".`),
            focus: centerOfBox(absoluteBox(hierarchyOf(flow), node.id)),
          }
        }),
    }),

    deleteNode: tool({
      description:
        "Delete a component (and every edge connected to it), a note, or a zone. Deleting a zone keeps what is inside it, in place. Locked components cannot be deleted.",
      inputSchema: input(
        {
          type: "object",
          properties: { id: idProperty },
          required: ["id"],
        },
        (fields) => ({ id: requireString(fields, "id", 128) }),
      ),
      execute: (args) =>
        edit((flow) => {
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          if (isLocked(node)) return { outcome: lockedRefusal(node.id) }
          const focus = centerOfBox(absoluteBox(hierarchyOf(flow), node.id))
          if (isZoneNode(node)) {
            const released = ungroupZone(flow.nodes, node.id)
            for (const placement of released) applyPlacement(flow, placement)
            flow.removeNode(node.id)
            tally.nodesDeleted += 1
            return {
              outcome: done(`Deleted zone "${node.id}"; its ${released.length} item(s) stay in place.`),
              focus,
            }
          }
          const attached = flow.edges
            .filter((edge) => edge.source === node.id || edge.target === node.id)
            .map((edge) => edge.id)
          flow.removeEdges(attached)
          flow.removeNode(node.id)
          tally.nodesDeleted += 1
          tally.edgesDeleted += attached.length
          return {
            outcome: done(`Deleted "${node.id}" and ${attached.length} connected edge(s).`),
            focus,
          }
        }),
    }),

    addEdge: tool({
      description:
        "Connect two existing components with a directed edge (arrow from source to target), saying how they talk: the action label, flow, protocol and note. Connecting the same pair again updates only the fields you give. Locked components can be connected.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            source: { type: "string", description: "ID of the component the arrow starts at." },
            target: { type: "string", description: "ID of the component the arrow points to." },
            label: { ...edgeLabelProperty, description: `Required for a new edge. ${edgeLabelProperty.description}` },
            flow: flowProperty,
            protocol: protocolProperty,
            note: edgeNoteProperty,
            routing: routingProperty,
            stroke: strokeProperty,
            arrowheads: arrowheadsProperty,
            sourceAnchor: anchorProperty("source"),
            targetAnchor: anchorProperty("target"),
            font: fontProperty,
          },
          required: ["source", "target", "label"],
        },
        (fields) => ({
          source: requireString(fields, "source", 128),
          target: requireString(fields, "target", 128),
          ...readEdgeFields(fields),
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          const source = componentOf(flow, args.source)
          const target = componentOf(flow, args.target)
          if (!source) return { outcome: refused(`No component with id "${args.source}".`) }
          if (!target) return { outcome: refused(`No component with id "${args.target}".`) }
          if (source.id === target.id) {
            return { outcome: refused("An edge must connect two different components.") }
          }
          const hierarchy = hierarchyOf(flow)
          const sourceBox = absoluteBox(hierarchy, source.id)
          const targetBox = absoluteBox(hierarchy, target.id)
          const sourceCenter = centerOfBox(sourceBox)
          const targetCenter = centerOfBox(targetBox)
          const focus = {
            x: (sourceCenter.x + targetCenter.x) / 2,
            y: (sourceCenter.y + targetCenter.y) / 2,
          }

          const existing = findEdge(flow, { source: source.id, target: target.id })
          if (existing) {
            flow.updateEdgeData(existing.id, edgeDataUpdate(existing, args))
            tally.edgesUpdated += 1
            changes.edges.add(existing.id)
            return { outcome: done(`Edge "${existing.id}" already existed; updated it.`), focus }
          }
          if (!args.label) {
            return {
              outcome: refused(
                'A new edge needs "label": the request that travels ("POST /orders", "INSERT orders", "OrderPlaced").',
              ),
            }
          }

          // Both ends automatic (spec 50): the canvas spreads them.
          const edge: CanvasEdge = {
            id: createEdgeId(),
            type: CANVAS_EDGE_TYPE,
            source: source.id,
            target: target.id,
            sourceHandle: null,
            targetHandle: null,
            data: newEdgeData(args),
          }
          flow.addEdge(edge)
          tally.edgesAdded += 1
          changes.edges.add(edge.id)
          const vague = isVagueLabel(args.label, edge.data?.flow)
            ? ` Its label is vague: use updateEdge to name the request that travels ("POST /orders", "INSERT orders", "OrderPlaced") and move the sentence to the note.`
            : ""
          return { outcome: done(`Added edge "${edge.id}" from "${source.id}" to "${target.id}".${vague}`), focus }
        }),
    }),

    updateEdge: tool({
      description:
        "Change an existing edge, chosen by its id or by its source and target: its action label, flow, protocol, note, routing, stroke, arrowheads, ends or font. Only the fields you give change; an empty protocol or note removes it.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: { type: "string", description: "ID of the edge." },
            source: { type: "string", description: "Source node ID (with target, instead of id)." },
            target: { type: "string", description: "Target node ID (with source, instead of id)." },
            label: edgeLabelProperty,
            flow: flowProperty,
            protocol: protocolProperty,
            note: edgeNoteProperty,
            routing: routingProperty,
            stroke: strokeProperty,
            arrowheads: arrowheadsProperty,
            sourceAnchor: anchorProperty("source"),
            targetAnchor: anchorProperty("target"),
            font: fontProperty,
          },
        },
        (fields) => {
          const edgeFields = readEdgeFields(fields)
          if (!hasEdgeFields(edgeFields)) {
            throw new Error(
              "Give at least one of label, flow, protocol, note, routing, stroke, arrowheads, sourceAnchor, targetAnchor or font",
            )
          }
          return { selector: readEdgeSelector(fields), ...edgeFields }
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const edge = findEdge(flow, args.selector)
          if (!edge) return { outcome: refused("No such edge.") }
          flow.updateEdgeData(edge.id, edgeDataUpdate(edge, args))
          tally.edgesUpdated += 1
          changes.edges.add(edge.id)
          const source = componentOf(flow, edge.source)
          return {
            outcome: done(`Updated edge "${edge.id}".`),
            focus: source ? centerOfBox(absoluteBox(hierarchyOf(flow), source.id)) : undefined,
          }
        }),
    }),

    deleteEdge: tool({
      description: "Delete an edge, by its id or by its source and target node IDs.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: { type: "string", description: "ID of the edge." },
            source: { type: "string", description: "Source node ID (with target, instead of id)." },
            target: { type: "string", description: "Target node ID (with source, instead of id)." },
          },
        },
        readEdgeSelector,
      ),
      execute: (args) =>
        edit((flow) => {
          const edge = findEdge(flow, args)
          if (!edge) return { outcome: refused("No such edge.") }
          flow.removeEdge(edge.id)
          tally.edgesDeleted += 1
          const source = componentOf(flow, edge.source)
          return {
            outcome: done(`Deleted edge "${edge.id}".`),
            focus: source ? centerOfBox(absoluteBox(hierarchyOf(flow), source.id)) : undefined,
          }
        }),
    }),

    addZone: tool({
      description: `Draw a zone (a boundary showing where components run) around existing nodes. The tool computes the zone's bounds with padding and puts the nodes inside it; list zones to nest them (at most ${MAX_ZONE_DEPTH} levels). The zone must not cover nodes that are not listed, nor overlap another zone: place the nodes of different zones with an empty grid column (or row) between them first. Locked components cannot be put in a zone.`,
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "New unique zone ID: lowercase letters, digits and hyphens, e.g. \"private-subnet\".",
            },
            label: {
              type: "string",
              description: `Zone title, at most ${MAX_ZONE_LABEL_LENGTH} characters ("Private subnet", "eu-west-1").`,
            },
            zoneKind: {
              type: "string",
              enum: [...ZONE_KINDS],
              description:
                "region: a cloud region; availability-zone: one data center of a region; vpc: a private network; subnet-public: reachable from the internet (load balancers, gateways); subnet-private: not reachable from the internet (services, data); cluster: a Kubernetes or compute cluster; tier: a layer such as web, app or data; trust-boundary: where trust changes (third parties, user devices); group: any other grouping.",
            },
            nodeIds: {
              type: "array",
              items: { type: "string" },
              description: "IDs of the components, notes and zones to put inside the zone.",
            },
            color: { ...colorProperty, description: "Optional tint; neutral by default." },
          },
          required: ["id", "label", "zoneKind", "nodeIds"],
        },
        (fields) => ({
          id: readNodeId(fields, "id"),
          label: requireString(fields, "label", MAX_ZONE_LABEL_LENGTH),
          zoneKind: requireEnum<ZoneKind>(fields, "zoneKind", ZONE_KINDS),
          nodeIds: requireIdList(fields, "nodeIds", MAX_ZONE_MEMBERS),
          color: readEnum<NodeColor>(fields, "color", COLOR_NAMES) ?? DEFAULT_NODE_COLOR,
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          if (flow.getNode(args.id)) {
            return { outcome: refused(`A node with id "${args.id}" already exists; pick another id.`) }
          }
          const missing = args.nodeIds.filter((id) => !flow.getNode(id))
          if (missing.length > 0) {
            return { outcome: refused(`No node with id ${missing.map((id) => `"${id}"`).join(", ")}.`) }
          }
          const locked = args.nodeIds.filter((id) => {
            const node = flow.getNode(id)
            return node !== undefined && isLocked(node)
          })
          if (locked.length > 0) {
            return {
              outcome: refused(
                `${locked.map((id) => `"${id}"`).join(", ")} ${locked.length === 1 ? "is" : "are"} locked and cannot be put in a zone: leave ${locked.length === 1 ? "it" : "them"} out.`,
              ),
            }
          }

          const sized = withLayoutSizes(flow.nodes)
          const grouped = groupIntoZone(sized, new Set(args.nodeIds))
          if (!grouped) {
            return {
              outcome: refused(`This would nest zones more than ${MAX_ZONE_DEPTH} levels deep.`),
            }
          }
          const hierarchy = readHierarchy(sized)
          const origin = grouped.zone.parentId
            ? hierarchy.absolute.get(grouped.zone.parentId) ?? { x: 0, y: 0 }
            : { x: 0, y: 0 }
          const zoneBox = {
            position: {
              x: origin.x + grouped.zone.position.x,
              y: origin.y + grouped.zone.position.y,
            },
            width: grouped.zone.width,
            height: grouped.zone.height,
          }

          // What the zone would cover without holding it: not a member, not
          // inside a member, not a zone the new one sits in.
          const inside = new Set(args.nodeIds)
          for (const id of args.nodeIds) {
            for (const descendant of descendantsOf(hierarchy, id)) inside.add(descendant)
          }
          const outer = new Set<string>()
          let parent = grouped.zone.parentId
          while (parent) {
            outer.add(parent)
            parent = hierarchy.parents.get(parent)
          }
          const covered = sized.filter(
            (node) =>
              !inside.has(node.id) &&
              !outer.has(node.id) &&
              boxesOverlap(zoneBox, absoluteBox(hierarchy, node.id)),
          )
          if (covered.length > 0) {
            const names = covered.map((node) => `"${node.id}"`).join(", ")
            return {
              outcome: refused(
                `A zone around ${args.nodeIds.map((id) => `"${id}"`).join(", ")} would span from (${zoneBox.position.x}, ${zoneBox.position.y}) to (${zoneBox.position.x + (zoneBox.width ?? 0)}, ${zoneBox.position.y + (zoneBox.height ?? 0)}) and overlap ${names}. Add them to nodeIds if they belong in it, or move nodes so an empty grid column or row separates this zone's nodes from the others, then try again.`,
              ),
            }
          }

          flow.addNode({
            ...grouped.zone,
            id: args.id,
            data: { label: args.label, zoneKind: args.zoneKind, color: args.color },
          })
          for (const placement of grouped.placements) {
            applyPlacement(flow, { ...placement, parentId: args.id })
            changes.nodes.add(placement.id)
          }
          tally.zonesAdded += 1
          changes.nodes.add(args.id)
          const center = centerOfBox(zoneBox)
          return {
            outcome: done(
              `Added zone "${args.id}" from (${zoneBox.position.x}, ${zoneBox.position.y}) to (${zoneBox.position.x + (zoneBox.width ?? 0)}, ${zoneBox.position.y + (zoneBox.height ?? 0)}) around ${grouped.placements.map((placement) => `"${placement.id}"`).join(", ")}${grouped.zone.parentId ? `, inside zone "${grouped.zone.parentId}"` : ""}.`,
            ),
            focus: center,
          }
        }),
    }),

    addNote: tool({
      description:
        "Add a sticky note explaining an assumption, decision, trade-off or risk, placed in free space near a node (or above the diagram when no node is given).",
      inputSchema: input(
        {
          type: "object",
          properties: {
            text: {
              type: "string",
              description: `The note, short and specific (one or two sentences, ideally under 140 characters; at most ${MAX_NOTE_TEXT_LENGTH}).`,
            },
            tone: {
              type: "string",
              enum: [...NOTE_TONES],
              description:
                "info: a remark or a stated assumption; decision: a design decision and its reason; tradeoff: what was given up for what; risk: a risk such as a single point of failure.",
            },
            near: {
              type: "string",
              description: "Optional ID of the node the note is about; it is placed next to it.",
            },
          },
          required: ["text", "tone"],
        },
        (fields) => ({
          text: requireString(fields, "text", MAX_NOTE_TEXT_LENGTH),
          tone: readEnum<NoteTone>(fields, "tone", NOTE_TONES) ?? DEFAULT_NOTE_TONE,
          near: readString(fields, "near", 128) || undefined,
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          const near = args.near ? flow.getNode(args.near) : undefined
          if (args.near && !near) return { outcome: refused(`No node with id "${args.near}".`) }
          const hierarchy = hierarchyOf(flow)
          const size = { width: DEFAULT_NOTE_WIDTH, height: estimateNoteHeight(args.text) }

          // Zones the note may sit in: those around its node. Any other zone
          // is kept clear, like a node.
          const allowed = new Set<string>()
          let parent = near ? hierarchy.parents.get(near.id) : undefined
          while (parent) {
            allowed.add(parent)
            parent = hierarchy.parents.get(parent)
          }
          const others = [...hierarchy.byId.values()]
            .filter((node) => !allowed.has(node.id))
            .map((node) => absoluteBox(hierarchy, node.id))

          let center: Point
          if (near) {
            const box = absoluteBox(hierarchy, near.id)
            center = {
              x: box.position.x + box.width / 2,
              y: box.position.y + box.height + NODE_GAP + size.height / 2,
            }
          } else if (others.length > 0) {
            const left = Math.min(...others.map((box) => box.position.x))
            const top = Math.min(...others.map((box) => box.position.y))
            center = { x: left + size.width / 2, y: top - NODE_GAP - size.height / 2 }
          } else {
            center = { x: 0, y: 0 }
          }
          const position = findFreePosition(topLeftFromCenter(center, size), size, others)
          const note: NoteNode = {
            id: freeId(flow, "note"),
            type: CANVAS_NOTE_TYPE,
            position,
            width: DEFAULT_NOTE_WIDTH,
            data: { text: args.text, tone: args.tone },
          }
          flow.addNode(note)
          const zone = adopt(flow, note.id)
          tally.notesAdded += 1
          changes.nodes.add(note.id)
          const focus = centerOfBox({ position, ...size })
          return {
            outcome: done(`Added ${args.tone} note "${note.id}" centered at (${focus.x}, ${focus.y})${inZoneText(zone)}.`),
            focus,
          }
        }),
    }),
  }
}
