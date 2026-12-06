import { mutateFlow, type MutableFlow } from "@liveblocks/react-flow/node"
import { jsonSchema, tool, type JSONSchema7 } from "ai"

import { createEdgeId, facingSides } from "@/lib/canvas-edges"
import {
  EDGE_PROTOCOLS,
  edgeProtocolName,
  edgeProtocolOf,
  storedEdgeProtocol,
} from "@/lib/edge-protocols"
import {
  centerOfBox,
  findFreePosition,
  normalizeSize,
  topLeftFromCenter,
  type Point,
} from "@/lib/canvas-layout"
import { isComponentNode, isZoneNode } from "@/lib/canvas-nodes"
import { readHierarchy, sizeOf } from "@/lib/canvas-zones"
import { nodeColorOf } from "@/lib/node-colors"
import { isComponentKind } from "@/lib/node-details"
import { componentKindName, componentKindOf } from "@/lib/system-components"
import { findTechnology, technologyName } from "@/lib/technologies"
import {
  ARROW_HEADS,
  COMPONENT_KINDS,
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  EDGE_FLOWS,
  EDGE_ROUTINGS,
  EDGE_STROKES,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  MAX_NODE_DESCRIPTION_LENGTH,
  MAX_NODE_TECH_LENGTH,
  NODE_COLOR_NAMES,
  NODE_SHAPES,
  type ArrowHead,
  type CanvasEdge,
  type CanvasEdgeData,
  type CanvasNode,
  type ComponentKind,
  type ComponentNode,
  type EdgeFlow,
  type EdgeRouting,
  type EdgeStroke,
  type NodeColor,
  type NodeShape,
} from "@/types/canvas"

import type { AgentPresence } from "./agent-presence"
import { getTaskLiveblocks } from "./liveblocks-client"

// The canvas actions the design agent can take, as AI SDK tools. Every tool
// validates its input against the canvas schema (allowed shapes, palette
// colors, sizes), applies the layout rules from `lib/canvas-layout.ts`, and
// writes to the room through `mutateFlow`, the server side of the same
// `useLiveblocksFlow` storage the editor uses, so changes reach every
// participant live. Tools run one at a time (see the task), so each one sees
// the previous one's result.

type CanvasFlow = MutableFlow<CanvasNode, CanvasEdge>

// The agent sees and edits components only: zones, notes and free text
// (spec 40) are left alone until spec 41 teaches it to use them. A node in
// a zone stores a position relative to the zone; the agent always works in
// canvas coordinates, converted here.

/** A component by ID; undefined for a missing ID or another node type. */
function componentOf(flow: CanvasFlow, id: string): ComponentNode | undefined {
  const node = flow.getNode(id)
  return node && isComponentNode(node) ? node : undefined
}

/** A node's box in canvas coordinates. */
function absoluteBox(flow: CanvasFlow, node: CanvasNode) {
  const position = readHierarchy(flow.nodes).absolute.get(node.id) ?? node.position
  return { position, width: node.width, height: node.height }
}

/** Every node but zones (which components may sit in), in canvas coordinates. */
function obstacles(flow: CanvasFlow, exceptId?: string) {
  const { absolute } = readHierarchy(flow.nodes)
  return flow.nodes
    .filter((node) => !isZoneNode(node) && node.id !== exceptId)
    .map((node) => ({ position: absolute.get(node.id) ?? node.position, ...sizeOf(node) }))
}

/** The stored position for a node whose top-left goes to `point` (canvas coordinates). */
function storedPosition(flow: CanvasFlow, node: CanvasNode, point: Point): Point {
  const { absolute } = readHierarchy(flow.nodes)
  const origin = node.parentId ? absolute.get(node.parentId) : undefined
  return origin ? { x: point.x - origin.x, y: point.y - origin.y } : point
}

// Nodes store palette names; legacy fill hexes still in a room are read as
// their name (`nodeColorOf`) and replaced by a name on update.
const COLOR_NAMES: readonly NodeColor[] = NODE_COLOR_NAMES

const MAX_LABEL_LENGTH = 60
const NODE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/

/** Counts of what a run changed, for status messages and the run output. */
export interface DesignTally {
  nodesAdded: number
  nodesUpdated: number
  nodesDeleted: number
  edgesAdded: number
  edgesDeleted: number
}

export function createTally(): DesignTally {
  return {
    nodesAdded: 0,
    nodesUpdated: 0,
    nodesDeleted: 0,
    edgesAdded: 0,
    edgesDeleted: 0,
  }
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
  if (value === undefined) return undefined
  const normalized = value.toLowerCase()
  if (!(allowed as readonly string[]).includes(normalized)) {
    throw new Error(`"${key}" must be one of: ${allowed.join(", ")}`)
  }
  return normalized as T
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
  description:
    "What the component is. Set it on every system component: it gives the node its standard shape, color, size and icon.",
}
const techProperty: JSONSchema7 = {
  type: "string",
  description: `Optional technology implementing the component, as its product name ("Redis", "PostgreSQL", "Kafka", "Stripe"), at most ${MAX_NODE_TECH_LENGTH} characters. Shown under the label.`,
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

const EDGE_PROTOCOLS_LIST = EDGE_PROTOCOLS.map((preset) => preset.name).join(", ")

interface EdgeArgs {
  flow?: EdgeFlow
  protocol?: string
  note?: string
  routing?: EdgeRouting
  stroke?: EdgeStroke
  arrowheads?: { start?: ArrowHead; end?: ArrowHead }
}

/**
 * The optional fields of a new edge: only those given, with the flow
 * defaulting to the protocol preset's usual flow (Kafka → stream).
 */
function newEdgeSemantics(args: EdgeArgs): Omit<CanvasEdgeData, "label"> {
  const flow =
    args.flow ?? (args.protocol ? edgeProtocolOf(args.protocol)?.defaultFlow : undefined)
  return {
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
  ].join(", ")
}

// ---------------------------------------------------------------------------
// Canvas helpers

/** Re-points every edge attached to `nodeId` at the sides facing its other end. */
function refreshEdgeHandles(flow: CanvasFlow, nodeId: string): void {
  for (const edge of flow.edges) {
    if (edge.source !== nodeId && edge.target !== nodeId) continue
    const source = componentOf(flow, edge.source)
    const target = componentOf(flow, edge.target)
    if (!source || !target) continue
    const [sourceHandle, targetHandle] = facingSides(
      absoluteBox(flow, source),
      absoluteBox(flow, target),
    )
    if (edge.sourceHandle !== sourceHandle || edge.targetHandle !== targetHandle) {
      flow.updateEdge(edge.id, { sourceHandle, targetHandle })
    }
  }
}

/** A short text description of the canvas, for the model's prompt. */
export function describeCanvas(
  allNodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): string {
  const nodes = allNodes.filter(isComponentNode)
  if (nodes.length === 0) return "The canvas is empty."
  const { absolute } = readHierarchy(allNodes)
  const nodeLines = nodes.map((node) => {
    const center = centerOfBox({ ...node, position: absolute.get(node.id) ?? node.position })
    const { kind, tech, description } = node.data
    const details = [
      ...(isComponentKind(kind) ? [`kind ${kind}`] : []),
      ...(tech ? [`tech "${technologyName(tech)}"`] : []),
      ...(description ? [`detail "${description}"`] : []),
    ]
    const label = node.data.label || (isComponentKind(kind) ? `(unnamed ${componentKindName(kind)})` : "")
    return `- id "${node.id}": "${label}" (${[...details, node.data.shape, nodeColorOf(node.data.color)].join(", ")}), center (${Math.round(center.x)}, ${Math.round(center.y)}), size ${node.width ?? "?"}×${node.height ?? "?"}`
  })
  const edgeLines = edges.map((edge) => {
    const details = describeEdgeDetails(edge.data)
    return `- id "${edge.id}": "${edge.source}" → "${edge.target}"${edge.data?.label ? ` ("${edge.data.label}")` : ""}${details ? ` (${details})` : ""}`
  })
  return [
    `Nodes (${nodes.length}):`,
    ...nodeLines,
    `Edges (${edges.length}):`,
    ...(edgeLines.length > 0 ? edgeLines : ["- none"]),
  ].join("\n")
}

/** Reads the room's current nodes and edges without changing anything. */
export async function readCanvas(
  roomId: string,
): Promise<{ nodes: CanvasNode[]; edges: CanvasEdge[] }> {
  let snapshot = { nodes: [] as CanvasNode[], edges: [] as CanvasEdge[] }
  await mutateFlow<CanvasNode, CanvasEdge>(
    { client: getTaskLiveblocks(), roomId },
    (flow) => {
      snapshot = { nodes: [...flow.nodes], edges: [...flow.edges] }
    },
  )
  return snapshot
}

// ---------------------------------------------------------------------------
// Tools

interface CanvasToolsOptions {
  roomId: string
  presence: AgentPresence
  tally: DesignTally
}

export function createCanvasTools({ roomId, presence, tally }: CanvasToolsOptions) {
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
    await mutateFlow<CanvasNode, CanvasEdge>(
      { client: getTaskLiveblocks(), roomId },
      (flow) => {
        result = change(flow)
      },
    )
    if (result.focus) await presence.moveTo(result.focus)
    return result.outcome
  }

  return {
    addNode: tool({
      description:
        "Add a node (a system component) to the canvas, centered on (x, y). Overlapping positions are moved to the nearest free grid cell.",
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
            color: { ...colorProperty, description: "Palette color name; optional when kind is set (the kind's color is used). Use one color per kind of component." },
            x: { type: "number", description: "Center x, in canvas units." },
            y: { type: "number", description: "Center y, in canvas units." },
            width: { type: "number", description: "Optional width; omit for the default size." },
            height: { type: "number", description: "Optional height; omit for the default size." },
          },
          required: ["id", "label", "x", "y"],
        },
        (fields) => {
          const id = requireString(fields, "id", 48).toLowerCase()
          if (!NODE_ID_PATTERN.test(id)) {
            throw new Error('"id" may only use lowercase letters, digits and hyphens')
          }
          const tech = readString(fields, "tech", MAX_NODE_TECH_LENGTH) || undefined
          const kind = kindFor(readEnum<ComponentKind>(fields, "kind", COMPONENT_KINDS), tech)
          const definition = kind ? componentKindOf(kind) : undefined
          const shape = readEnum<NodeShape>(fields, "shape", NODE_SHAPES) ?? definition?.shape
          const color = readEnum<NodeColor>(fields, "color", COLOR_NAMES) ?? definition?.color
          if (!shape) throw new Error('"shape" is required when no kind is given')
          if (!color) throw new Error('"color" is required when no kind is given')
          // The kind's default size only applies with its own shape.
          const defaultSize = definition?.shape === shape ? definition.size : undefined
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
          const size = normalizeSize(args.shape, args.width, args.height)
          const position = findFreePosition(
            topLeftFromCenter({ x: args.x, y: args.y }, size),
            size,
            obstacles(flow),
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
            },
          }
          flow.addNode(node)
          tally.nodesAdded += 1
          const center = centerOfBox(node)
          return {
            outcome: done(`Added "${args.id}" centered at (${center.x}, ${center.y}).`),
            focus: center,
          }
        }),
    }),

    moveNode: tool({
      description:
        "Move an existing node so it is centered on (x, y). Overlapping positions are moved to the nearest free grid cell.",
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
          const node = componentOf(flow, args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const size = normalizeSize(node.data.shape, node.width, node.height)
          const position = findFreePosition(
            topLeftFromCenter({ x: args.x, y: args.y }, size),
            size,
            obstacles(flow, node.id),
          )
          flow.updateNode(node.id, { position: storedPosition(flow, node, position) })
          refreshEdgeHandles(flow, node.id)
          tally.nodesUpdated += 1
          const center = centerOfBox({ position, ...size })
          return {
            outcome: done(`Moved "${node.id}" to center (${center.x}, ${center.y}).`),
            focus: center,
          }
        }),
    }),

    resizeNode: tool({
      description: "Resize an existing node, keeping its center in place.",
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
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const size = normalizeSize(node.data.shape, args.width, args.height)
          const center = centerOfBox(absoluteBox(flow, node))
          flow.updateNode(node.id, {
            position: storedPosition(flow, node, topLeftFromCenter(center, size)),
            ...size,
          })
          refreshEdgeHandles(flow, node.id)
          tally.nodesUpdated += 1
          return {
            outcome: done(`Resized "${node.id}" to ${size.width}×${size.height}.`),
            focus: center,
          }
        }),
    }),

    updateNode: tool({
      description:
        "Change an existing node's label, kind, tech, description, color and/or shape. An empty tech or description removes it. Changing the kind alone keeps the node's shape and color.",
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
          }
          if (
            update.label === undefined &&
            !update.kind &&
            update.tech === undefined &&
            update.description === undefined &&
            !update.color &&
            !update.shape
          ) {
            throw new Error("Give at least one of label, kind, tech, description, color or shape")
          }
          return update
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const node = componentOf(flow, args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          flow.updateNodeData(node.id, {
            ...(args.label !== undefined && { label: args.label }),
            ...(args.kind && { kind: args.kind }),
            ...(args.tech !== undefined && { tech: args.tech || undefined }),
            ...(args.description !== undefined && {
              description: args.description || undefined,
            }),
            ...(args.color && { color: args.color }),
            ...(args.shape && { shape: args.shape }),
          })
          tally.nodesUpdated += 1
          return {
            outcome: done(`Updated "${node.id}".`),
            focus: centerOfBox(absoluteBox(flow, node)),
          }
        }),
    }),

    deleteNode: tool({
      description: "Delete a node and every edge connected to it.",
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
          const node = componentOf(flow, args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const focus = centerOfBox(absoluteBox(flow, node))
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
        "Connect two existing nodes with a directed edge (arrow from source to target), saying how they talk: flow, protocol, action label and note. Connecting the same pair again updates only the fields you give; an empty protocol or note removes it.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            source: { type: "string", description: "ID of the node the arrow starts at." },
            target: { type: "string", description: "ID of the node the arrow points to." },
            label: {
              type: "string",
              description:
                "Optional action, as a short verb phrase (\"writes orders\", \"publishes OrderPlaced\"). Not the protocol, which has its own field.",
            },
            flow: {
              type: "string",
              enum: [...EDGE_FLOWS],
              description:
                "How the components talk. sync: request waiting for a response (solid line); async: fire and forget (dashed); stream: continuous events (dashed, animated); replication: data copied between stores (dotted, two heads); dependency: uses or depends on (dotted). Defaults to the protocol's usual flow.",
            },
            protocol: {
              type: "string",
              description: `Optional protocol, at most ${MAX_EDGE_PROTOCOL_LENGTH} characters: a preset (${EDGE_PROTOCOLS_LIST}) or another short name.`,
            },
            note: {
              type: "string",
              description: `Optional small annotation ("≈ 12 ms", "5k req/s", "only on a miss"), at most ${MAX_EDGE_NOTE_LENGTH} characters.`,
            },
            routing: {
              type: "string",
              enum: [...EDGE_ROUTINGS],
              description: "Optional path style; elbow (right angles) by default.",
            },
            stroke: {
              type: "string",
              enum: [...EDGE_STROKES],
              description: "Optional stroke; leave it out so the flow decides.",
            },
            startArrowhead: {
              type: "string",
              enum: [...ARROW_HEADS],
              description:
                "Optional head at the source end; \"arrow\" shows request/response. none by default.",
            },
            endArrowhead: {
              type: "string",
              enum: [...ARROW_HEADS],
              description: "Optional head at the target end; arrow by default.",
            },
          },
          required: ["source", "target"],
        },
        (fields) => {
          const protocol = readString(fields, "protocol", MAX_EDGE_PROTOCOL_LENGTH)
          const start = readEnum<ArrowHead>(fields, "startArrowhead", ARROW_HEADS)
          const end = readEnum<ArrowHead>(fields, "endArrowhead", ARROW_HEADS)
          return {
            source: requireString(fields, "source", 128),
            target: requireString(fields, "target", 128),
            label: readString(fields, "label", MAX_LABEL_LENGTH),
            flow: readEnum<EdgeFlow>(fields, "flow", EDGE_FLOWS),
            // "" clears the field.
            protocol:
              protocol === undefined ? undefined : protocol && storedEdgeProtocol(protocol),
            note: readString(fields, "note", MAX_EDGE_NOTE_LENGTH),
            routing: readEnum<EdgeRouting>(fields, "routing", EDGE_ROUTINGS),
            stroke: readEnum<EdgeStroke>(fields, "stroke", EDGE_STROKES),
            arrowheads: start || end ? { start, end } : undefined,
          }
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const source = componentOf(flow, args.source)
          const target = componentOf(flow, args.target)
          if (!source) return { outcome: refused(`No node with id "${args.source}".`) }
          if (!target) return { outcome: refused(`No node with id "${args.target}".`) }
          if (source.id === target.id) {
            return { outcome: refused("An edge must connect two different nodes.") }
          }
          const sourceBox = absoluteBox(flow, source)
          const targetBox = absoluteBox(flow, target)
          const sourceCenter = centerOfBox(sourceBox)
          const targetCenter = centerOfBox(targetBox)
          const focus = {
            x: (sourceCenter.x + targetCenter.x) / 2,
            y: (sourceCenter.y + targetCenter.y) / 2,
          }

          const existing = flow.edges.find(
            (edge) => edge.source === source.id && edge.target === target.id,
          )
          if (existing) {
            const current = existing.data?.arrowheads
            // A protocol preset sets its usual flow when the edge has none.
            const nextFlow =
              args.flow ??
              (existing.data?.flow
                ? undefined
                : args.protocol
                  ? edgeProtocolOf(args.protocol)?.defaultFlow
                  : undefined)
            flow.updateEdgeData(existing.id, {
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
            })
            return { outcome: done(`Edge "${existing.id}" already existed; updated it.`), focus }
          }

          const [sourceHandle, targetHandle] = facingSides(sourceBox, targetBox)
          const edge: CanvasEdge = {
            id: createEdgeId(),
            type: CANVAS_EDGE_TYPE,
            source: source.id,
            target: target.id,
            sourceHandle,
            targetHandle,
            data: { label: args.label ?? "", ...newEdgeSemantics(args) },
          }
          flow.addEdge(edge)
          tally.edgesAdded += 1
          return { outcome: done(`Added edge "${edge.id}" from "${source.id}" to "${target.id}".`), focus }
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
        (fields) => {
          const selector = {
            id: readString(fields, "id", 128),
            source: readString(fields, "source", 128),
            target: readString(fields, "target", 128),
          }
          if (!selector.id && !(selector.source && selector.target)) {
            throw new Error("Give the edge id, or both source and target")
          }
          return selector
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const edge = args.id
            ? flow.getEdge(args.id)
            : flow.edges.find(
                (candidate) =>
                  candidate.source === args.source && candidate.target === args.target,
              )
          if (!edge) return { outcome: refused("No such edge.") }
          flow.removeEdge(edge.id)
          tally.edgesDeleted += 1
          const source = componentOf(flow, edge.source)
          return {
            outcome: done(`Deleted edge "${edge.id}".`),
            focus: source ? centerOfBox(absoluteBox(flow, source)) : undefined,
          }
        }),
    }),
  }
}
