import { mutateFlow, type MutableFlow } from "@liveblocks/react-flow/node"
import { jsonSchema, tool, type JSONSchema7 } from "ai"

import { createEdgeId, facingSides } from "@/lib/canvas-edges"
import {
  centerOfBox,
  findFreePosition,
  normalizeSize,
  topLeftFromCenter,
  type Point,
} from "@/lib/canvas-layout"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  NODE_COLORS,
  NODE_SHAPES,
  type CanvasEdge,
  type CanvasNode,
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

const COLOR_NAMES = NODE_COLORS.map((color) => color.name)
type ColorName = (typeof NODE_COLORS)[number]["name"]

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

function requireEnum<T extends string>(
  fields: Fields,
  key: string,
  allowed: readonly T[],
): T {
  const value = readEnum(fields, key, allowed)
  if (value === undefined) throw new Error(`"${key}" is required`)
  return value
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
    "rectangle: general component; pill: service or process; cylinder: database or storage; hexagon: external system or boundary; diamond: decision or gateway; circle: event, user or endpoint.",
}
const colorProperty: JSONSchema7 = {
  type: "string",
  enum: COLOR_NAMES,
  description: "Palette color name. Use one color per kind of component.",
}
const labelProperty: JSONSchema7 = {
  type: "string",
  description: `Short component name, at most ${MAX_LABEL_LENGTH} characters.`,
}

function colorFill(name: ColorName): NodeColor {
  return NODE_COLORS.find((color) => color.name === name)!.fill
}

function colorName(fill: string): string {
  return NODE_COLORS.find((color) => color.fill === fill)?.name ?? "neutral"
}

// ---------------------------------------------------------------------------
// Canvas helpers

/** Re-points every edge attached to `nodeId` at the sides facing its other end. */
function refreshEdgeHandles(flow: CanvasFlow, nodeId: string): void {
  for (const edge of flow.edges) {
    if (edge.source !== nodeId && edge.target !== nodeId) continue
    const source = flow.getNode(edge.source)
    const target = flow.getNode(edge.target)
    if (!source || !target) continue
    const [sourceHandle, targetHandle] = facingSides(source, target)
    if (edge.sourceHandle !== sourceHandle || edge.targetHandle !== targetHandle) {
      flow.updateEdge(edge.id, { sourceHandle, targetHandle })
    }
  }
}

/** A short text description of the canvas, for the model's prompt. */
export function describeCanvas(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): string {
  if (nodes.length === 0) return "The canvas is empty."
  const nodeLines = nodes.map((node) => {
    const center = centerOfBox(node)
    return `- id "${node.id}": "${node.data.label}" (${node.data.shape}, ${colorName(node.data.color)}), center (${Math.round(center.x)}, ${Math.round(center.y)}), size ${node.width ?? "?"}×${node.height ?? "?"}`
  })
  const edgeLines = edges.map(
    (edge) =>
      `- id "${edge.id}": "${edge.source}" → "${edge.target}"${edge.data?.label ? ` ("${edge.data.label}")` : ""}`,
  )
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
            shape: shapeProperty,
            color: colorProperty,
            x: { type: "number", description: "Center x, in canvas units." },
            y: { type: "number", description: "Center y, in canvas units." },
            width: { type: "number", description: "Optional width; omit for the shape's default." },
            height: { type: "number", description: "Optional height; omit for the shape's default." },
          },
          required: ["id", "label", "shape", "color", "x", "y"],
        },
        (fields) => {
          const id = requireString(fields, "id", 48).toLowerCase()
          if (!NODE_ID_PATTERN.test(id)) {
            throw new Error('"id" may only use lowercase letters, digits and hyphens')
          }
          return {
            id,
            label: requireString(fields, "label", MAX_LABEL_LENGTH),
            shape: requireEnum<NodeShape>(fields, "shape", NODE_SHAPES),
            color: requireEnum<ColorName>(fields, "color", COLOR_NAMES),
            x: requireNumber(fields, "x"),
            y: requireNumber(fields, "y"),
            width: readNumber(fields, "width"),
            height: readNumber(fields, "height"),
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
            flow.nodes,
          )
          const node: CanvasNode = {
            id: args.id,
            type: CANVAS_NODE_TYPE,
            position,
            ...size,
            data: { label: args.label, color: colorFill(args.color), shape: args.shape },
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
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const size = normalizeSize(node.data.shape, node.width, node.height)
          const position = findFreePosition(
            topLeftFromCenter({ x: args.x, y: args.y }, size),
            size,
            flow.nodes.filter((other) => other.id !== node.id),
          )
          flow.updateNode(node.id, { position })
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
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const size = normalizeSize(node.data.shape, args.width, args.height)
          const center = centerOfBox(node)
          flow.updateNode(node.id, { position: topLeftFromCenter(center, size), ...size })
          refreshEdgeHandles(flow, node.id)
          tally.nodesUpdated += 1
          return {
            outcome: done(`Resized "${node.id}" to ${size.width}×${size.height}.`),
            focus: center,
          }
        }),
    }),

    updateNode: tool({
      description: "Change an existing node's label, color and/or shape.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            id: idProperty,
            label: labelProperty,
            color: colorProperty,
            shape: shapeProperty,
          },
          required: ["id"],
        },
        (fields) => {
          const update = {
            id: requireString(fields, "id", 128),
            label: readString(fields, "label", MAX_LABEL_LENGTH),
            color: readEnum<ColorName>(fields, "color", COLOR_NAMES),
            shape: readEnum<NodeShape>(fields, "shape", NODE_SHAPES),
          }
          if (update.label === undefined && !update.color && !update.shape) {
            throw new Error("Give at least one of label, color or shape")
          }
          return update
        },
      ),
      execute: (args) =>
        edit((flow) => {
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          flow.updateNodeData(node.id, {
            ...(args.label !== undefined && { label: args.label }),
            ...(args.color && { color: colorFill(args.color) }),
            ...(args.shape && { shape: args.shape }),
          })
          tally.nodesUpdated += 1
          return { outcome: done(`Updated "${node.id}".`), focus: centerOfBox(node) }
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
          const node = flow.getNode(args.id)
          if (!node) return { outcome: refused(`No node with id "${args.id}".`) }
          const attached = flow.edges
            .filter((edge) => edge.source === node.id || edge.target === node.id)
            .map((edge) => edge.id)
          flow.removeEdges(attached)
          flow.removeNode(node.id)
          tally.nodesDeleted += 1
          tally.edgesDeleted += attached.length
          return {
            outcome: done(`Deleted "${node.id}" and ${attached.length} connected edge(s).`),
            focus: centerOfBox(node),
          }
        }),
    }),

    addEdge: tool({
      description:
        "Connect two existing nodes with a directed edge (arrow from source to target). Connecting the same pair again only updates the label.",
      inputSchema: input(
        {
          type: "object",
          properties: {
            source: { type: "string", description: "ID of the node the arrow starts at." },
            target: { type: "string", description: "ID of the node the arrow points to." },
            label: {
              type: "string",
              description: "Optional short label, e.g. a protocol or action (\"HTTPS\", \"publishes\").",
            },
          },
          required: ["source", "target"],
        },
        (fields) => ({
          source: requireString(fields, "source", 128),
          target: requireString(fields, "target", 128),
          label: readString(fields, "label", MAX_LABEL_LENGTH) ?? "",
        }),
      ),
      execute: (args) =>
        edit((flow) => {
          const source = flow.getNode(args.source)
          const target = flow.getNode(args.target)
          if (!source) return { outcome: refused(`No node with id "${args.source}".`) }
          if (!target) return { outcome: refused(`No node with id "${args.target}".`) }
          if (source.id === target.id) {
            return { outcome: refused("An edge must connect two different nodes.") }
          }
          const sourceCenter = centerOfBox(source)
          const targetCenter = centerOfBox(target)
          const focus = {
            x: (sourceCenter.x + targetCenter.x) / 2,
            y: (sourceCenter.y + targetCenter.y) / 2,
          }

          const existing = flow.edges.find(
            (edge) => edge.source === source.id && edge.target === target.id,
          )
          if (existing) {
            flow.updateEdgeData(existing.id, { label: args.label })
            return { outcome: done(`Edge "${existing.id}" already existed; label updated.`), focus }
          }

          const [sourceHandle, targetHandle] = facingSides(source, target)
          const edge: CanvasEdge = {
            id: createEdgeId(),
            type: CANVAS_EDGE_TYPE,
            source: source.id,
            target: target.id,
            sourceHandle,
            targetHandle,
            data: { label: args.label },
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
          const source = flow.getNode(edge.source)
          return {
            outcome: done(`Deleted edge "${edge.id}".`),
            focus: source ? centerOfBox(source) : undefined,
          }
        }),
    }),
  }
}
