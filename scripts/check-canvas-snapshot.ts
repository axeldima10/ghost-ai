/**
 * Canvas snapshot round-trip check (`npm run canvas:check`).
 *
 * - every starter template survives `toCanvasSnapshot` → JSON →
 *   `parseCanvasSnapshot` unchanged, with palette names;
 * - a canvas saved before spec 36 (legacy fill hexes, any letter case) loads
 *   with the matching palette names, and saving live nodes that still hold a
 *   hex writes names;
 * - unknown colors are rejected;
 * - the spec request schema accepts legacy and new colors;
 * - Sketch strokes are the same for the same node and differ between nodes;
 * - system components (spec 37): `kind` / `tech` / `description` survive a
 *   round-trip, nodes without them save exactly as before, invalid values
 *   are rejected, the catalogs are consistent with the messages, the
 *   library search finds English, French and technology names, and only
 *   CC0 logos are used.
 * - edge semantics (spec 38): `flow` / `protocol` / `routing` / `stroke` /
 *   `arrowheads` / `note` survive a round-trip, label-only edges save
 *   exactly as before, invalid values are rejected and long texts cut, the
 *   style follows the flow, protocol presets resolve, new edges copy the
 *   last used style and start async from queues, and the spec prompt
 *   describes connections.
 * - properties panel (spec 39): `textSize`, `locked` and the layer
 *   (`zIndex`) survive a round-trip and are written only when set, invalid
 *   values are rejected, and the panel's edit rules hold (kind, technology,
 *   protocol, text size, layers, duplicate, direction, shared values).
 * - reattaching connections (spec 39a): a moved end keeps the connection's
 *   ID and data; drops on the same node or with nothing changed are refused.
 * - brand logos and icon display (37a): every logo's brand color reads on
 *   every node fill of both themes, `display` survives a round-trip and is
 *   written only when `icon`, only components can be shown as an icon, and
 *   switching resizes around the center.
 * - zones and notes (spec 40): zones, notes and free text survive a
 *   round-trip with their parents, zones come before their children, a
 *   missing or non-zone parent, a loop and nesting past 3 levels are
 *   rejected on load and repaired on save, grouping / ungrouping / dropping
 *   into a zone / deleting a zone keep everything where it is drawn,
 *   duplicates follow their zone, and the spec prompt lists zones and notes.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import enMessages from "@/messages/en.json"
import frMessages from "@/messages/fr.json"
import { CANVAS_TEMPLATES } from "@/components/editor/starter-templates"
import { createCanvasEdge, reconnectedEdge } from "@/lib/canvas-edges"
import {
  EDGE_PROTOCOLS,
  edgeProtocolName,
  findEdgeProtocol,
  storedEdgeProtocol,
} from "@/lib/edge-protocols"
import {
  edgeArrowheadsOf,
  edgeRoutingOf,
  edgeStrokeOf,
  isEdgeAnimated,
} from "@/lib/edge-style"
import { sketchEdgePath } from "@/lib/sketch-paths"
import {
  createComponentNode,
  parseComponentPlacement,
  searchLibrary,
} from "@/lib/component-library"
import { parseCanvasSnapshot, toCanvasSnapshot } from "@/lib/canvas-snapshot"
import {
  DUPLICATE_OFFSET,
  duplicateItems,
  editableNodes,
  displayBox,
  restackLayers,
  reversedEdge,
  sharedValue,
  withEdgeNote,
  withEdgeProtocol,
  withNodeDescription,
  withNodeDisplay,
  withNodeKind,
  withNodeLocked,
  withNodeTech,
  withNodeTextSize,
} from "@/lib/selection-edits"
import { nodeColorOf, toNodeColorName } from "@/lib/node-colors"
import { contrastRatio, LOGO_MIN_CONTRAST, logoColors } from "@/lib/brand-colors"
import { ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { nodeDisplayOf } from "@/lib/node-appearance"
import { iconTileSize } from "@/components/editor/node-shape"
import { sketchShapePaths } from "@/lib/sketch-paths"
import { specRequestSchema } from "@/lib/spec-input"
import { COMPONENT_CATALOG, componentKindOf } from "@/lib/system-components"
import { findTechnology, TECHNOLOGIES } from "@/lib/technologies"
import { describeCanvasForSpec, SPEC_SECTIONS } from "@/trigger/spec/instructions"
import {
  adoptionOf,
  groupIntoZone,
  itemsLeftInside,
  normalizeHierarchy,
  planZoneDeletion,
  readHierarchy,
  ungroupZone,
  withPlacement,
} from "@/lib/canvas-zones"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  COMPONENT_KINDS,
  LEGACY_NODE_FILLS,
  NODE_COLOR_NAMES,
  type CanvasEdge,
  type ComponentNode as CanvasNode,
} from "@/types/canvas"

let checks = 0
function check(name: string, run: () => void) {
  run()
  checks += 1
  console.log(`ok - ${name}`)
}

function legacyNode(id: string, color: string): Record<string, unknown> {
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: 0, y: 0 },
    width: 160,
    height: 80,
    data: { label: id, color, shape: "rectangle" },
  }
}

check("templates round-trip unchanged with palette names", () => {
  for (const template of CANVAS_TEMPLATES) {
    const saved = toCanvasSnapshot(template.nodes, template.edges)
    const loaded = parseCanvasSnapshot(JSON.parse(JSON.stringify(saved)))
    assert.deepEqual(loaded, saved, template.id)
    for (const node of saved.nodes) {
      assert.ok(NODE_COLOR_NAMES.includes((node as CanvasNode).data.color as never), node.id)
    }
  }
})

check("legacy hex colors load as palette names", () => {
  const nodes = NODE_COLOR_NAMES.flatMap((name) => [
    legacyNode(`${name}-upper`, LEGACY_NODE_FILLS[name]),
    legacyNode(`${name}-lower`, LEGACY_NODE_FILLS[name].toLowerCase()),
  ])
  const loaded = parseCanvasSnapshot({ nodes, edges: [] })
  assert.ok(loaded)
  for (const node of loaded.nodes) {
    assert.equal((node as CanvasNode).data.color, node.id.replace(/-(upper|lower)$/, ""))
  }
})

check("mixed legacy and new colors round-trip to names", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [legacyNode("a", "#10233D"), legacyNode("b", "teal")],
    edges: [],
  })
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.deepEqual(
    loaded.nodes.map((node) => (node as CanvasNode).data.color),
    ["blue", "teal"],
  )
})

check("saving live nodes that hold a legacy hex writes names", () => {
  const live = [legacyNode("live", "#3C1618") as unknown as CanvasNode]
  const saved = toCanvasSnapshot(live, [])
  assert.equal((saved.nodes[0] as CanvasNode).data.color, "red")
})

check("unknown colors are rejected", () => {
  for (const color of ["#123456", "magenta", "", 42, null]) {
    assert.equal(
      parseCanvasSnapshot({ nodes: [legacyNode("x", color as string)], edges: [] }),
      null,
      String(color),
    )
    assert.equal(toNodeColorName(color), null)
  }
  assert.equal(nodeColorOf("#123456"), "neutral")
})

check("spec requests accept legacy and new colors", () => {
  const parsed = specRequestSchema.safeParse({
    roomId: "room-abc123",
    chatHistory: [],
    nodes: [legacyNode("a", "#0F2E18"), legacyNode("b", "purple")],
    edges: [],
  })
  assert.ok(parsed.success)
  assert.deepEqual(
    (parsed.data.nodes as CanvasNode[]).map((node) => node.data.color),
    ["green", "purple"],
  )
})

check("sketch strokes are stable per node", () => {
  const first = sketchShapePaths("node-1", "cylinder", 140, 100)
  const second = sketchShapePaths("node-1", "cylinder", 140, 100.2)
  const other = sketchShapePaths("node-2", "cylinder", 140, 100)
  assert.deepEqual(first, second)
  assert.notDeepEqual(first, other)
})

function componentNode(
  id: string,
  data: Record<string, unknown>,
): Record<string, unknown> {
  return { ...legacyNode(id, "orange"), data: { label: "", color: "orange", shape: "cylinder", ...data } }
}

check("component fields round-trip; plain nodes save unchanged", () => {
  const input = {
    nodes: [
      componentNode("cache", { kind: "cache", tech: "redis" }),
      componentNode("orders", { label: "Orders", kind: "message-queue", shape: "queue", description: "topic: orders" }),
      componentNode("custom", { kind: "service", tech: "Elixir / Phoenix" }),
      legacyNode("plain", "blue"),
    ],
    edges: [],
  }
  const loaded = parseCanvasSnapshot(input)
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.deepEqual(loaded.nodes[0].data, { label: "", color: "orange", shape: "cylinder", kind: "cache", tech: "redis" })
  assert.equal((loaded.nodes[1] as CanvasNode).data.description, "topic: orders")
  assert.equal((loaded.nodes[2] as CanvasNode).data.tech, "Elixir / Phoenix")
  assert.deepEqual(Object.keys(loaded.nodes[3].data).sort(), ["color", "label", "shape"])
})

check("empty component texts are dropped, invalid ones rejected", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [componentNode("a", { kind: "cache", tech: "  ", description: "" })],
    edges: [],
  })
  assert.ok(loaded)
  assert.deepEqual(Object.keys(loaded.nodes[0].data).sort(), ["color", "kind", "label", "shape"])
  for (const data of [
    { kind: "mainframe" },
    { kind: 3 },
    { tech: 42 },
    { tech: "x".repeat(41) },
    { description: "x".repeat(81) },
  ]) {
    assert.equal(parseCanvasSnapshot({ nodes: [componentNode("x", data)], edges: [] }), null, JSON.stringify(data))
  }
})

check("saving live nodes cuts over-long texts and drops unknown kinds", () => {
  const live = [
    componentNode("a", { kind: "mainframe", tech: "t".repeat(60), description: "d".repeat(100) }) as unknown as CanvasNode,
  ]
  const saved = toCanvasSnapshot(live, [])
  assert.equal((saved.nodes[0] as CanvasNode).data.kind, undefined)
  assert.equal((saved.nodes[0] as CanvasNode).data.tech?.length, 40)
  assert.equal((saved.nodes[0] as CanvasNode).data.description?.length, 80)
  assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(saved))))
})

check("spec requests keep component fields", () => {
  const parsed = specRequestSchema.safeParse({
    roomId: "room-abc123",
    chatHistory: [],
    nodes: [componentNode("cache", { kind: "cache", tech: "redis", description: "TTL 10 s" })],
    edges: [],
  })
  assert.ok(parsed.success)
  const node = (parsed.data.nodes as CanvasNode[])[0]
  assert.equal(node.data.kind, "cache")
  assert.equal(node.data.tech, "redis")
})

check("the spec prompt names components by kind and technology", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      componentNode("cache", { label: "Sessions", kind: "cache", tech: "redis", description: "TTL 10 s" }),
      componentNode("lb", { kind: "load-balancer", shape: "hexagon" }),
      legacyNode("plain", "blue"),
    ],
    edges: [],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, [])
  assert.match(text, /"Sessions": kind: Cache; tech: Redis; detail: TTL 10 s/)
  assert.match(text, /"Load balancer" \(unnamed, id "lb"\): kind: Load balancer/)
  assert.match(text, /"plain": plain rectangle, likely component\/client/)
})

check("catalogs are consistent with the messages", () => {
  assert.deepEqual(
    COMPONENT_CATALOG.map((kind) => kind.id).sort(),
    [...COMPONENT_KINDS].sort(),
  )
  const enKinds: Record<string, string> = enMessages.canvas.components.kinds
  const frKinds: Record<string, string> = frMessages.canvas.components.kinds
  for (const kind of COMPONENT_CATALOG) {
    // The search knows each kind by its English and French names, and the
    // AI prompts use the English one (the first keyword).
    assert.equal(kind.keywords[0], enKinds[kind.id], kind.id)
    assert.ok(kind.keywords.includes(frKinds[kind.id]), `${kind.id} French name`)
  }
  const ids = new Set<string>()
  for (const tech of TECHNOLOGIES) {
    assert.ok(!ids.has(tech.id), `duplicate ${tech.id}`)
    ids.add(tech.id)
    assert.ok(componentKindOf(tech.kind), tech.id)
    assert.ok(tech.id.length <= 40 && tech.name.length <= 40, tech.id)
  }
})

check("only CC0 logos are used", () => {
  for (const tech of TECHNOLOGIES) {
    const license = tech.logo?.license
    assert.ok(!license || license.type === "CC0-1.0", `${tech.id}: ${license?.type}`)
  }
})

check("library search finds English, French and technology names", () => {
  const first = (query: string) => searchLibrary(query)[0]?.id
  assert.equal(first("lb"), "kind:load-balancer")
  assert.equal(first("redis"), "tech:redis")
  assert.equal(first("file d'attente"), "kind:message-queue")
  assert.equal(first("File d’attente"), "kind:message-queue")
  assert.equal(first("entrepot"), "kind:data-warehouse")
  assert.equal(first("message queue"), "kind:message-queue")
  assert.equal(first("postgres"), "tech:postgresql")
  assert.equal(first("k8s"), "tech:kubernetes")
  assert.ok(searchLibrary("cache").some((item) => item.id === "tech:redis") === false)
  assert.deepEqual(searchLibrary("   "), [])
  assert.deepEqual(searchLibrary("zzzz"), [])
})

check("dropping a technology creates its kind with tech set", () => {
  const placement = parseComponentPlacement(JSON.stringify({ kind: "cache", tech: "redis" }))
  assert.deepEqual(placement, { kind: "cache", tech: "redis" })
  const node = createComponentNode(placement!, { x: 100, y: 100 })
  assert.equal(node.data.shape, "cylinder")
  assert.equal(node.data.color, "orange")
  assert.equal(node.data.tech, "redis")
  assert.equal(node.position.x + (node.width ?? 0) / 2, 100)
  assert.ok(parseCanvasSnapshot({ nodes: [node], edges: [] }))
  assert.equal(parseComponentPlacement(JSON.stringify({ kind: "nope" })), null)
  assert.equal(parseComponentPlacement(JSON.stringify({ kind: "cache", tech: "nope" })), null)
  assert.equal(findTechnology("Node.js")?.id, "nodejs")
  assert.equal(findTechnology("postgresql")?.kind, "sql-database")
})

check("queue sketch shape draws a body and a rim", () => {
  const paths = sketchShapePaths("queue-1", "queue", 180, 80)
  assert.ok(paths.fill.length > 0 && paths.stroke.length > 0)
})

// ---------------------------------------------------------------------------
// Edge semantics (spec 38)

function edgeRecord(id: string, data?: Record<string, unknown>): Record<string, unknown> {
  return {
    id,
    type: CANVAS_EDGE_TYPE,
    source: "a",
    target: "b",
    sourceHandle: "right",
    targetHandle: "left",
    ...(data !== undefined && { data }),
  }
}

const twoNodes = [legacyNode("a", "blue"), legacyNode("b", "orange")]

check("edge fields round-trip; label-only edges save unchanged", () => {
  const loaded = parseCanvasSnapshot({
    nodes: twoNodes,
    edges: [
      edgeRecord("full", {
        label: "charge card",
        flow: "sync",
        protocol: "grpc",
        routing: "curved",
        stroke: "dotted",
        arrowheads: { start: "arrow", end: "triangle" },
        note: "≈ 12 ms",
      }),
      edgeRecord("free", { label: "", flow: "stream", protocol: "NATS JetStream" }),
      edgeRecord("plain", { label: "reads" }),
      edgeRecord("legacy"),
    ],
  })
  assert.ok(loaded)
  const saved = JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges)))
  assert.deepEqual(parseCanvasSnapshot(saved), loaded)
  assert.deepEqual(loaded.edges[0].data, {
    label: "charge card",
    flow: "sync",
    protocol: "grpc",
    routing: "curved",
    stroke: "dotted",
    arrowheads: { start: "arrow", end: "triangle" },
    note: "≈ 12 ms",
  })
  assert.equal(loaded.edges[1].data?.protocol, "NATS JetStream")
  assert.deepEqual(saved.edges[2].data, { label: "reads" })
  assert.deepEqual(saved.edges[3].data, { label: "" })
})

check("invalid edge fields are rejected, empty texts dropped", () => {
  const loaded = parseCanvasSnapshot({
    nodes: twoNodes,
    edges: [edgeRecord("e", { label: "x", protocol: "  ", note: "" })],
  })
  assert.ok(loaded)
  assert.deepEqual(loaded.edges[0].data, { label: "x" })
  for (const data of [
    { flow: "rpc" },
    { routing: "zigzag" },
    { stroke: "wavy" },
    { arrowheads: { start: "arrow" } },
    { arrowheads: { start: "arrow", end: "star" } },
    { arrowheads: "arrow" },
    { protocol: 7 },
    { protocol: "p".repeat(25) },
    { note: "n".repeat(33) },
  ]) {
    assert.equal(
      parseCanvasSnapshot({ nodes: twoNodes, edges: [edgeRecord("e", { label: "", ...data })] }),
      null,
      JSON.stringify(data),
    )
  }
})

check("saving live edges cuts long texts and drops unknown values", () => {
  const live = [
    edgeRecord("e", {
      label: "x",
      flow: "rpc",
      routing: "zigzag",
      protocol: "p".repeat(40),
      note: "n".repeat(50),
      arrowheads: { start: "star", end: "arrow" },
    }) as unknown as CanvasEdge,
  ]
  const saved = toCanvasSnapshot([], live)
  assert.deepEqual(saved.edges[0].data, {
    label: "x",
    protocol: "p".repeat(24),
    note: "n".repeat(32),
  })
})

check("edge style follows the flow unless set", () => {
  assert.equal(edgeRoutingOf(undefined), "elbow")
  assert.equal(edgeStrokeOf(undefined), "solid")
  assert.deepEqual(edgeArrowheadsOf(undefined), { start: "none", end: "arrow" })
  assert.equal(edgeStrokeOf({ flow: "sync" }), "solid")
  assert.equal(edgeStrokeOf({ flow: "async" }), "dashed")
  assert.equal(edgeStrokeOf({ flow: "stream" }), "dashed")
  assert.equal(edgeStrokeOf({ flow: "replication" }), "dotted")
  assert.equal(edgeStrokeOf({ flow: "dependency" }), "dotted")
  assert.deepEqual(edgeArrowheadsOf({ flow: "replication" }), { start: "arrow", end: "arrow" })
  assert.deepEqual(edgeArrowheadsOf({ flow: "dependency" }), { start: "none", end: "arrow" })
  assert.equal(edgeStrokeOf({ flow: "async", stroke: "solid" }), "solid")
  assert.deepEqual(
    edgeArrowheadsOf({ flow: "replication", arrowheads: { start: "none", end: "dot" } }),
    { start: "none", end: "dot" },
  )
  assert.equal(isEdgeAnimated({ flow: "stream" }), true)
  assert.equal(isEdgeAnimated({ flow: "stream", stroke: "solid" }), false)
  assert.equal(isEdgeAnimated({ flow: "async" }), false)
  assert.equal(isEdgeAnimated({ flow: "dependency" }), false)
})

check("protocol presets resolve by ID, name and alias", () => {
  assert.equal(EDGE_PROTOCOLS.length, 18)
  assert.equal(new Set(EDGE_PROTOCOLS.map((preset) => preset.id)).size, 18)
  assert.equal(findEdgeProtocol("HTTP/2")?.id, "http2")
  assert.equal(findEdgeProtocol("grpc")?.name, "gRPC")
  assert.equal(findEdgeProtocol("Redis protocol")?.id, "redis")
  assert.equal(findEdgeProtocol("s3 api")?.id, "s3")
  assert.equal(findEdgeProtocol("Kafka")?.defaultFlow, "stream")
  assert.equal(findEdgeProtocol("AMQP")?.defaultFlow, "async")
  assert.equal(findEdgeProtocol("SQL")?.defaultFlow, "sync")
  assert.equal(storedEdgeProtocol("WebSocket"), "websocket")
  assert.equal(storedEdgeProtocol("NATS"), "NATS")
  assert.equal(edgeProtocolName("grpc"), "gRPC")
  assert.equal(edgeProtocolName("NATS"), "NATS")
  for (const preset of EDGE_PROTOCOLS) {
    assert.ok(preset.name.length <= 24, preset.id)
  }
})

check("new edges copy the last used style and start async from queues", () => {
  const connection = { source: "a", target: "b", sourceHandle: "right", targetHandle: "left" }
  assert.deepEqual(createCanvasEdge(connection).data, { label: "" })
  const styled = createCanvasEdge(connection, {
    style: { routing: "straight", stroke: "dashed", arrowheads: { start: "dot", end: "triangle" } },
  })
  assert.deepEqual(styled.data, {
    label: "",
    routing: "straight",
    stroke: "dashed",
    arrowheads: { start: "dot", end: "triangle" },
  })
  for (const kind of ["message-queue", "event-stream", "pubsub-topic"] as const) {
    assert.equal(createCanvasEdge(connection, { sourceKind: kind }).data?.flow, "async", kind)
  }
  assert.equal(createCanvasEdge(connection, { sourceKind: "service" }).data?.flow, undefined)
})

check("the spec prompt describes connections", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      componentNode("a", { label: "API", kind: "service" }),
      componentNode("b", { label: "Payments", kind: "payment-provider" }),
    ],
    edges: [
      edgeRecord("rich", {
        label: "charge card",
        flow: "sync",
        protocol: "grpc",
        note: "≈ 12 ms",
        arrowheads: { start: "arrow", end: "arrow" },
      }),
      edgeRecord("old", { label: "HTTPS" }),
    ],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, loaded.edges)
  assert.match(text, /"API" → "Payments" \(sync; two-way; gRPC; charge card; note: ≈ 12 ms\)/)
  assert.match(text, /"API" → "Payments" \(HTTPS\)/)
})

check("sketched edges are stable for every routing path", () => {
  for (const d of ["M0 0 L100 0 L100 80", "M0,0 C50,0 50,80 100,80", "M 0,0L 100,80"]) {
    assert.equal(sketchEdgePath("edge-1", d), sketchEdgePath("edge-1", d))
    assert.ok(sketchEdgePath("edge-1", d).length > 0)
  }
})

// ---------------------------------------------------------------------------
// Properties panel (spec 39)

check("text size, lock and layer round-trip; defaults are not written", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      { ...legacyNode("big", "blue"), zIndex: 3, data: { label: "Big", color: "blue", shape: "rectangle", textSize: "l", locked: true } },
      { ...legacyNode("defaults", "blue"), zIndex: 0, data: { label: "D", color: "blue", shape: "rectangle", textSize: "m", locked: false } },
      { ...legacyNode("below", "teal"), zIndex: -2 },
    ],
    edges: [],
  })
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.equal(loaded.nodes[0].zIndex, 3)
  assert.deepEqual(loaded.nodes[0].data, { label: "Big", color: "blue", shape: "rectangle", textSize: "l", locked: true })
  assert.equal("zIndex" in loaded.nodes[1], false)
  assert.deepEqual(Object.keys(loaded.nodes[1].data).sort(), ["color", "label", "shape"])
  assert.equal(loaded.nodes[2].zIndex, -2)
})

check("invalid text sizes, locks and layers are rejected", () => {
  const withData = (data: Record<string, unknown>) =>
    parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), data: { label: "x", color: "blue", shape: "rectangle", ...data } }], edges: [] })
  assert.equal(withData({ textSize: "xl" }), null)
  assert.equal(withData({ textSize: 2 }), null)
  assert.equal(withData({ locked: "yes" }), null)
  for (const zIndex of [1.5, "2", Number.NaN]) {
    assert.equal(parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), zIndex }], edges: [] }), null)
  }
})

check("saving live nodes drops React Flow lock flags and unknown values", () => {
  const live = {
    ...(legacyNode("x", "blue") as CanvasNode),
    draggable: false,
    deletable: false,
    data: { label: "x", color: "blue", shape: "rectangle", textSize: "huge", locked: true },
  } as unknown as CanvasNode
  const [saved] = toCanvasSnapshot([live], []).nodes
  assert.equal("draggable" in saved, false)
  assert.equal("deletable" in saved, false)
  assert.deepEqual(saved.data, { label: "x", color: "blue", shape: "rectangle", locked: true })
})

function nodeOf(id: string, data: Partial<CanvasNode["data"]> = {}, extra: Partial<CanvasNode> = {}): CanvasNode {
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: 10, y: 20 },
    width: 160,
    height: 80,
    data: { label: id, color: "neutral", shape: "rectangle", ...data },
    ...extra,
  }
}

check("changing the kind takes its shape and default color, keeps custom ones", () => {
  const plain = nodeOf("p").data
  assert.deepEqual(withNodeKind(plain, "cache"), { ...plain, kind: "cache", shape: "cylinder", color: "orange" })
  const custom = { ...plain, color: "teal" as const }
  assert.equal(withNodeKind(custom, "cache").color, "teal")
  const cache = withNodeKind(plain, "cache")
  // The previous kind's default color follows the kind; a foreign catalog tech is dropped.
  const queue = withNodeKind({ ...cache, tech: "redis" }, "message-queue")
  assert.equal(queue.color, "pink")
  assert.equal(queue.shape, "queue")
  assert.equal("tech" in queue, false)
  assert.equal(withNodeKind({ ...cache, tech: "My cache" }, "nosql-database").tech, "My cache")
  const cleared = withNodeKind({ ...cache, tech: "redis" }, null)
  assert.equal("kind" in cleared, false)
  assert.equal(cleared.shape, "cylinder")
})

check("technology: catalog names become IDs, free text stays, empty clears", () => {
  const plain = nodeOf("p").data
  const redis = withNodeTech(plain, "Redis")
  assert.equal(redis.tech, "redis")
  assert.equal(redis.kind, "cache")
  assert.equal(withNodeTech({ ...plain, kind: "service" }, "postgresql").kind, "service")
  assert.equal(withNodeTech(plain, "  Elixir   Phoenix ").tech, "Elixir Phoenix")
  assert.equal(withNodeTech(plain, "x".repeat(60)).tech?.length, 40)
  assert.equal("tech" in withNodeTech(redis, "  "), false)
  assert.equal(withNodeDescription(plain, " TTL  10 s ").description, "TTL 10 s")
  assert.equal("description" in withNodeDescription({ ...plain, description: "x" }, ""), false)
})

check("text size and lock store only non-default values", () => {
  const plain = nodeOf("p").data
  assert.equal(withNodeTextSize(plain, "s").textSize, "s")
  assert.equal("textSize" in withNodeTextSize({ ...plain, textSize: "l" }, "m"), false)
  assert.equal(withNodeLocked(plain, true).locked, true)
  assert.equal("locked" in withNodeLocked({ ...plain, locked: true }, false), false)
  assert.deepEqual(
    editableNodes([nodeOf("a"), nodeOf("b", { locked: true })]).map((node) => node.id),
    ["a"],
  )
})

check("protocol presets set the usual flow only when there is none", () => {
  const kafka = withEdgeProtocol({ label: "" }, "Kafka")
  assert.deepEqual(kafka, { label: "", protocol: "kafka", flow: "stream" })
  assert.equal(withEdgeProtocol({ label: "", flow: "sync" }, "kafka").flow, "sync")
  assert.deepEqual(withEdgeProtocol({ label: "" }, "Thrift"), { label: "", protocol: "Thrift" })
  assert.equal("protocol" in withEdgeProtocol(kafka, ""), false)
  assert.equal(withEdgeNote({ label: "" }, " ≈ 12 ms ").note, "≈ 12 ms")
  assert.equal("note" in withEdgeNote({ label: "", note: "x" }, " "), false)
})

check("layers bring the chosen nodes above or below the rest, in order", () => {
  const nodes = [nodeOf("a", {}, { zIndex: 2 }), nodeOf("b"), nodeOf("c", {}, { zIndex: 5 }), nodeOf("d", {}, { zIndex: -1 })]
  const front = restackLayers(nodes, new Set(["d", "a"]), "front")
  assert.deepEqual([...front], [["d", 6], ["a", 7]])
  const back = restackLayers(nodes, new Set(["c", "b"]), "back")
  assert.deepEqual([...back], [["b", -3], ["c", -2]])
})

check("duplicate copies nodes, unlocked and offset, with the edges between them", () => {
  const a = nodeOf("a", { locked: true, kind: "cache" }, { zIndex: 4 })
  const b = nodeOf("b")
  const edges: CanvasEdge[] = [
    { id: "ab", type: CANVAS_EDGE_TYPE, source: "a", target: "b", sourceHandle: "right", targetHandle: "left", data: { label: "reads", flow: "sync" } },
    { id: "ac", type: CANVAS_EDGE_TYPE, source: "a", target: "c", data: { label: "" } },
  ]
  const copies = duplicateItems([a, b], edges)
  assert.equal(copies.nodes.length, 2)
  const [copyA, copyB] = copies.nodes
  assert.notEqual(copyA.id, "a")
  assert.deepEqual(copyA.position, { x: 10 + DUPLICATE_OFFSET, y: 20 + DUPLICATE_OFFSET })
  assert.equal(copyA.zIndex, 4)
  assert.equal(copyA.selected, true)
  assert.deepEqual(copyA.data, { label: "a", color: "neutral", shape: "rectangle", kind: "cache" })
  assert.equal(copies.edges.length, 1)
  assert.equal(copies.edges[0].source, copyA.id)
  assert.equal(copies.edges[0].target, copyB.id)
  assert.deepEqual(copies.edges[0].data, { label: "reads", flow: "sync" })
  assert.notEqual(copies.edges[0].data, edges[0].data)
})

check("swapping direction swaps ends and handles; shared values", () => {
  assert.deepEqual(
    reversedEdge({ source: "a", target: "b", sourceHandle: "right", targetHandle: null }),
    { source: "b", target: "a", sourceHandle: null, targetHandle: "right" },
  )
  assert.equal(sharedValue([1, 1, 1], (value) => value), 1)
  assert.equal(sharedValue([1, 2], (value) => value), undefined)
  assert.equal(sharedValue([], (value) => value), undefined)
})

check("brand logo colors read on every node fill of both themes", () => {
  const css = readFileSync("app/globals.css", "utf8")
  const fills = [...css.matchAll(/--node-[a-z]+-fill:\s*(#[0-9a-f]{6})/gi)].map((match) => match[1])
  assert.equal(fills.length, NODE_COLOR_NAMES.length * 2, "light and dark fills")
  const light = fills.slice(0, NODE_COLOR_NAMES.length)
  const dark = fills.slice(NODE_COLOR_NAMES.length)
  for (const tech of TECHNOLOGIES) {
    if (!tech.logo) continue
    const colors = logoColors(tech.logo.hex)
    for (const fill of light) {
      assert.ok(contrastRatio(colors.light, fill) >= LOGO_MIN_CONTRAST, `${tech.id} light on ${fill}`)
    }
    for (const fill of dark) {
      assert.ok(contrastRatio(colors.dark, fill) >= LOGO_MIN_CONTRAST, `${tech.id} dark on ${fill}`)
    }
  }
  // A brand color that already reads is kept as it is; a black logo turns
  // near-white (not gray) in the dark theme.
  assert.equal(logoColors("DC382D").light, "#dc382d")
  assert.equal(logoColors("000000").light, "#000000")
  assert.ok(contrastRatio(logoColors("000000").dark, "#ffffff") < 1.3)
})

check("icon display round-trips and is written only when set", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      { ...legacyNode("icon", "orange"), data: { label: "", color: "orange", shape: "cylinder", kind: "cache", tech: "redis", display: "icon" } },
      { ...legacyNode("shape", "orange"), data: { label: "", color: "orange", shape: "cylinder", kind: "cache", display: "shape" } },
    ],
    edges: [],
  })
  assert.ok(loaded)
  assert.equal((loaded.nodes[0] as CanvasNode).data.display, "icon")
  assert.equal("display" in loaded.nodes[1].data, false)
  const again = parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))))
  assert.deepEqual(again, loaded)
  assert.equal(
    parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), data: { label: "x", color: "blue", shape: "rectangle", display: "logo" } }], edges: [] }),
    null,
  )
})

check("only components show as an icon; switching resizes around the center", () => {
  const cache = { label: "", color: "orange" as const, shape: "cylinder" as const, kind: "cache" as const }
  const plain = { label: "p", color: "neutral" as const, shape: "rectangle" as const }
  assert.deepEqual(withNodeDisplay(cache, "icon"), { ...cache, display: "icon" })
  assert.equal(withNodeDisplay(plain, "icon"), plain)
  assert.deepEqual(withNodeDisplay({ ...cache, display: "icon" }, "shape"), cache)
  assert.equal("display" in withNodeKind({ ...cache, display: "icon" }, null), false)
  assert.equal(nodeDisplayOf({ display: "icon" }, true), "icon")
  assert.equal(nodeDisplayOf({ display: "icon" }, false), "shape")

  const size = componentKindOf("cache").size
  const node = { position: { x: 100, y: 100 }, width: size.width, height: size.height, data: cache }
  const toIcon = displayBox(node, "icon")
  assert.equal(toIcon.width, ICON_NODE_SIZE.width)
  assert.equal(toIcon.height, ICON_NODE_SIZE.height)
  assert.equal(toIcon.position.x + ICON_NODE_SIZE.width / 2, 100 + size.width / 2)
  assert.equal(toIcon.position.y + ICON_NODE_SIZE.height / 2, 100 + size.height / 2)
  const back = displayBox({ ...node, ...toIcon }, "shape")
  assert.deepEqual(back, { position: { x: 100, y: 100 }, width: size.width, height: size.height })

  assert.equal(iconTileSize(ICON_NODE_SIZE.width, ICON_NODE_SIZE.height), 72)
  assert.equal(iconTileSize(40, 40), 32)
  assert.equal(iconTileSize(400, 400), 112)
})

check("reattaching an end keeps the connection, refuses self and no-op drops", () => {
  const edge: CanvasEdge = {
    id: "e1",
    type: CANVAS_EDGE_TYPE,
    source: "a",
    target: "b",
    sourceHandle: "right",
    targetHandle: "left",
    data: { label: "charge card", flow: "sync", protocol: "grpc", routing: "curved", arrowheads: { start: "dot", end: "arrow" }, note: "≈ 12 ms" },
  }
  const moved = reconnectedEdge(edge, { source: "a", target: "c", sourceHandle: "right", targetHandle: "top" })
  assert.ok(moved)
  assert.equal(moved.id, "e1")
  assert.deepEqual(moved.data, edge.data)
  assert.deepEqual(
    { source: moved.source, target: moved.target, sourceHandle: moved.sourceHandle, targetHandle: moved.targetHandle },
    { source: "a", target: "c", sourceHandle: "right", targetHandle: "top" },
  )
  const otherSide = reconnectedEdge(edge, { source: "a", target: "b", sourceHandle: "bottom", targetHandle: "left" })
  assert.equal(otherSide?.sourceHandle, "bottom")
  assert.equal(reconnectedEdge(edge, { source: "a", target: "a", sourceHandle: "right", targetHandle: "top" }), null)
  assert.equal(reconnectedEdge(edge, { source: "a", target: "b", sourceHandle: "right", targetHandle: "left" }), null)
  // The moved edge still saves and loads like any other.
  const loaded = parseCanvasSnapshot(
    JSON.parse(
      JSON.stringify(
        toCanvasSnapshot([legacyNode("a", "blue") as CanvasNode, legacyNode("c", "teal") as CanvasNode], [moved]),
      ),
    ),
  )
  assert.equal(loaded?.edges[0].target, "c")
})

// ---------------------------------------------------------------------------
// Spec 40: zones, notes and free text

type AnyNode = Parameters<typeof toCanvasSnapshot>[0][number]

function zoneRecord(id: string, x: number, y: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: "canvasZone",
    position: { x, y },
    width: 400,
    height: 300,
    data: { label: id, zoneKind: "vpc", color: "blue" },
    ...extra,
  }
}

function childRecord(id: string, parentId: string | undefined, x: number, y: number) {
  return { ...legacyNode(id, "blue"), position: { x, y }, ...(parentId && { parentId }) }
}

/** Absolute top-left of every node, from a node list. */
function absoluteOf(nodes: readonly AnyNode[]) {
  const { absolute } = readHierarchy(nodes)
  return Object.fromEntries([...absolute].map(([id, point]) => [id, point]))
}

check("zones, notes and free text round-trip, parents first", () => {
  const input = {
    nodes: [
      childRecord("api", "subnet", 40, 60),
      { id: "title", type: "canvasText", position: { x: 0, y: -80 }, width: 320, data: { text: "Checkout flow — v2" } },
      zoneRecord("subnet", 20, 40, { parentId: "vpc", data: { label: "", zoneKind: "subnet-private", color: "teal" } }),
      { id: "why", type: "canvasNote", position: { x: 10, y: 10 }, width: 200, parentId: "vpc", data: { text: "Postgres over Mongo:\nwe need joins", tone: "decision" } },
      zoneRecord("vpc", 0, 0, { zIndex: -2 }),
    ],
    edges: [],
  }
  const loaded = parseCanvasSnapshot(input)
  assert.ok(loaded)
  const order = loaded.nodes.map((node) => node.id)
  assert.ok(order.indexOf("vpc") < order.indexOf("subnet"))
  assert.ok(order.indexOf("subnet") < order.indexOf("api"))
  assert.ok(order.indexOf("vpc") < order.indexOf("why"))
  const again = parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))))
  assert.deepEqual(again, loaded)
  const byId = new Map(loaded.nodes.map((node) => [node.id, node]))
  assert.equal(byId.get("api")?.parentId, "subnet")
  assert.equal(byId.get("vpc")?.zIndex, -2)
  assert.deepEqual(byId.get("why")?.data, { text: "Postgres over Mongo:\nwe need joins", tone: "decision" })
  assert.deepEqual(byId.get("subnet")?.data, { label: "", zoneKind: "subnet-private", color: "teal" })
  assert.deepEqual(absoluteOf(loaded.nodes).api, { x: 60, y: 100 })
})

check("invalid zones, notes, text and parents are rejected", () => {
  const ok = (nodes: unknown[]) => parseCanvasSnapshot({ nodes, edges: [] }) !== null
  assert.ok(ok([zoneRecord("z", 0, 0), childRecord("a", "z", 0, 0)]))
  // A parent that is missing, or not a zone.
  assert.ok(!ok([childRecord("a", "ghost", 0, 0)]))
  assert.ok(!ok([childRecord("b", undefined, 0, 0), childRecord("a", "b", 0, 0)]))
  // A loop of parents, and a zone inside itself.
  assert.ok(!ok([zoneRecord("x", 0, 0, { parentId: "y" }), zoneRecord("y", 0, 0, { parentId: "x" })]))
  assert.ok(!ok([zoneRecord("x", 0, 0, { parentId: "x" })]))
  // Three levels of zones are fine (and a component in the third); four are not.
  const three = [zoneRecord("z1", 0, 0), zoneRecord("z2", 0, 0, { parentId: "z1" }), zoneRecord("z3", 0, 0, { parentId: "z2" })]
  assert.ok(ok([...three, childRecord("a", "z3", 0, 0)]))
  assert.ok(!ok([...three, zoneRecord("z4", 0, 0, { parentId: "z3" })]))
  // Bad data per type.
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "", zoneKind: "datacenter", color: "blue" } })]))
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "", zoneKind: "vpc", color: "#10233D" } })]))
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "x".repeat(61), zoneKind: "vpc", color: "blue" } })]))
  assert.ok(!ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "x".repeat(501), tone: "info" } }]))
  assert.ok(!ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "", tone: "warning" } }]))
  assert.ok(!ok([{ id: "t", type: "canvasText", position: { x: 0, y: 0 }, data: { text: 3 } }]))
  assert.ok(!ok([{ ...childRecord("a", undefined, 0, 0), parentId: "" }]))
  assert.ok(ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "x".repeat(500), tone: "risk" } }]))
})

check("saving repairs parent links the parser would refuse, keeping positions", () => {
  // Live data after a concurrent delete or a bad write: a missing parent, a
  // component as parent, a fourth level of zones.
  const live = [
    zoneRecord("z1", 100, 100),
    zoneRecord("z2", 10, 10, { parentId: "z1" }),
    zoneRecord("z3", 10, 10, { parentId: "z2" }),
    zoneRecord("z4", 10, 10, { parentId: "z3" }),
    childRecord("plain", undefined, 500, 500),
    childRecord("under-plain", "plain", 5, 5),
    childRecord("orphan", "deleted-zone", 7, 7),
  ] as unknown as AnyNode[]
  const saved = toCanvasSnapshot(live, [])
  const loaded = parseCanvasSnapshot(JSON.parse(JSON.stringify(saved)))
  assert.ok(loaded)
  const byId = new Map(loaded.nodes.map((node) => [node.id, node]))
  assert.equal(byId.get("z3")?.parentId, "z2")
  assert.equal(byId.get("z4")?.parentId, undefined)
  assert.deepEqual(byId.get("z4")?.position, { x: 130, y: 130 })
  assert.equal(byId.get("under-plain")?.parentId, undefined)
  assert.deepEqual(byId.get("under-plain")?.position, { x: 505, y: 505 })
  assert.deepEqual(byId.get("orphan")?.position, { x: 7, y: 7 })
  // React Flow gets parents first too.
  const ids = normalizeHierarchy(live).map((node) => node.id)
  assert.ok(ids.indexOf("z1") < ids.indexOf("z2") && ids.indexOf("z2") < ids.indexOf("z3"))
})

check("group into a zone wraps the selection with padding and keeps positions", () => {
  const nodes = [
    zoneRecord("outer", 1000, 1000, { width: 800, height: 600 }),
    childRecord("a", "outer", 100, 100),
    childRecord("b", "outer", 400, 200),
    childRecord("c", undefined, 0, 0),
  ] as unknown as AnyNode[]
  const before = absoluteOf(nodes)
  const grouped = groupIntoZone(nodes, new Set(["a", "b"]))
  assert.ok(grouped)
  assert.equal(grouped.zone.parentId, "outer")
  assert.equal(grouped.zone.type, "canvasZone")
  const after = [
    ...nodes.map((node) => {
      const placement = grouped.placements.find((p) => p.id === node.id)
      return placement ? withPlacement(node, placement) : node
    }),
    grouped.zone,
  ]
  const moved = absoluteOf(after)
  assert.deepEqual(moved.a, before.a)
  assert.deepEqual(moved.b, before.b)
  assert.equal(readHierarchy(after).parents.get("a"), grouped.zone.id)
  // 40 px padding, plus room for the title on top.
  assert.deepEqual(moved[grouped.zone.id], { x: 1100 - 40, y: 1100 - 40 - 24 })
  assert.equal(grouped.zone.width, 300 + 160 + 80)
  // Nodes in different zones are grouped at the top level.
  const mixed = groupIntoZone(nodes, new Set(["a", "c"]))
  assert.equal(mixed?.zone.parentId, undefined)
  // A zone and its child: only the zone moves in, the child follows it.
  const withParent = groupIntoZone(nodes, new Set(["outer", "a"]))
  assert.deepEqual(withParent?.placements.map((p) => p.id), ["outer"])
  // No room for a fourth level.
  const deep = [
    zoneRecord("z1", 0, 0),
    zoneRecord("z2", 0, 0, { parentId: "z1" }),
    zoneRecord("z3", 0, 0, { parentId: "z2" }),
    childRecord("a", "z3", 0, 0),
  ] as unknown as AnyNode[]
  assert.equal(groupIntoZone(deep, new Set(["a"])), null)
  assert.ok(groupIntoZone(deep, new Set(["z1"])) === null)
  assert.equal(groupIntoZone(nodes, new Set()), null)
})

check("ungroup moves children to the outer zone without moving them", () => {
  const nodes = [
    zoneRecord("outer", 100, 100, { width: 900, height: 900 }),
    zoneRecord("inner", 50, 50, { parentId: "outer" }),
    childRecord("a", "inner", 10, 20),
    childRecord("b", "inner", 30, 40),
  ] as unknown as AnyNode[]
  const before = absoluteOf(nodes)
  const placements = ungroupZone(nodes, "inner")
  assert.deepEqual(placements.map((p) => [p.id, p.parentId]), [["a", "outer"], ["b", "outer"]])
  const after = nodes
    .filter((node) => node.id !== "inner")
    .map((node) => {
      const placement = placements.find((p) => p.id === node.id)
      return placement ? withPlacement(node, placement) : node
    })
  assert.deepEqual(absoluteOf(after).a, before.a)
  assert.deepEqual(absoluteOf(after).b, before.b)
  // At the top level, the parent is removed.
  const top = ungroupZone(nodes, "outer")
  assert.deepEqual(top.map((p) => [p.id, p.parentId]), [["inner", null]])
  assert.equal("parentId" in withPlacement(nodes[1], top[0]), false)
})

check("nodes dropped inside a zone join it, dragged out leave it", () => {
  const nodes = [
    zoneRecord("vpc", 0, 0, { width: 1000, height: 1000 }),
    zoneRecord("subnet", 100, 100, { parentId: "vpc", width: 300, height: 300 }),
    childRecord("in-subnet", undefined, 150, 150),
    childRecord("outside", undefined, 2000, 2000),
    childRecord("leaving", "subnet", 900, 900),
  ] as unknown as AnyNode[]
  const hierarchy = readHierarchy(nodes)
  // Center (230, 190) is inside the subnet, the deepest zone there.
  const joined = adoptionOf(hierarchy, "in-subnet")
  assert.deepEqual(joined, { id: "in-subnet", parentId: "subnet", position: { x: 50, y: 50 } })
  assert.equal(adoptionOf(hierarchy, "outside"), null)
  // Center at (1080, 1040): outside the subnet and the VPC.
  const left = adoptionOf(hierarchy, "leaving")
  assert.deepEqual(left, { id: "leaving", parentId: null, position: { x: 1000, y: 1000 } })
  // A zone never joins itself or a zone inside it.
  assert.equal(adoptionOf(hierarchy, "vpc"), null)
  // A zone that would make a fourth level stays out.
  const deep = [
    zoneRecord("z1", 0, 0, { width: 1000, height: 1000 }),
    zoneRecord("z2", 0, 0, { parentId: "z1", width: 1000, height: 1000 }),
    zoneRecord("z3", 0, 0, { parentId: "z2", width: 1000, height: 1000 }),
    zoneRecord("new", 100, 100, { width: 100, height: 100 }),
  ] as unknown as AnyNode[]
  assert.equal(adoptionOf(readHierarchy(deep), "new")?.parentId, "z2")
})

check("deleting a zone: zone only keeps its content, everything spares locked nodes", () => {
  const nodes = [
    zoneRecord("outer", 100, 100, { width: 900, height: 900 }),
    zoneRecord("inner", 50, 50, { parentId: "outer" }),
    childRecord("a", "inner", 10, 20),
    { ...childRecord("locked", "inner", 30, 40), data: { label: "l", color: "blue", shape: "rectangle", locked: true } },
  ] as unknown as AnyNode[]
  const chosen = new Set(["inner"])
  assert.equal(itemsLeftInside(nodes, chosen), 2)
  assert.equal(itemsLeftInside(nodes, new Set(["inner", "a", "locked"])), 0)
  const only = planZoneDeletion(nodes, chosen, "zone", () => false)
  assert.deepEqual([...only.removed], ["inner"])
  assert.deepEqual(only.placements.map((p) => [p.id, p.parentId, p.position]), [
    ["a", "outer", { x: 60, y: 70 }],
    ["locked", "outer", { x: 80, y: 90 }],
  ])
  const everything = planZoneDeletion(nodes, chosen, "everything", (id) => id === "locked")
  assert.deepEqual([...everything.removed].sort(), ["a", "inner"])
  assert.deepEqual(everything.placements.map((p) => [p.id, p.parentId]), [["locked", "outer"]])
  const all = planZoneDeletion(nodes, new Set(["outer"]), "zone", () => false)
  assert.deepEqual(all.placements.map((p) => [p.id, p.parentId, p.position]), [["inner", null, { x: 150, y: 150 }]])
})

check("duplicates follow their zone; zone copies take their content", () => {
  const nodes = [
    zoneRecord("z", 0, 0),
    childRecord("a", "z", 10, 10),
    { id: "n", type: "canvasNote", position: { x: 5, y: 5 }, width: 200, parentId: "z", data: { text: "why", tone: "risk" } },
  ] as unknown as AnyNode[]
  const childOnly = duplicateItems([nodes[1]], [])
  assert.equal(childOnly.nodes[0].parentId, "z")
  assert.deepEqual(childOnly.nodes[0].position, { x: 10 + DUPLICATE_OFFSET, y: 10 + DUPLICATE_OFFSET })
  const withZone = duplicateItems([nodes[2], nodes[0], nodes[1]], [])
  const zoneCopy = withZone.nodes.find((node) => node.type === "canvasZone")
  assert.ok(zoneCopy && zoneCopy.id !== "z")
  assert.equal(withZone.nodes[0], zoneCopy)
  const copies = withZone.nodes.filter((node) => node.type !== "canvasZone")
  assert.ok(copies.every((node) => node.parentId === zoneCopy.id))
  assert.deepEqual(copies.find((node) => node.type === "canvasNote")?.data, { text: "why", tone: "risk" })
  // Copies stay where the original is inside the copied zone.
  assert.deepEqual(copies.find((node) => node.type === "canvasNode")?.position, { x: 10, y: 10 })
  // And they save.
  assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot([...nodes, ...withZone.nodes], [])))))
})

check("layers: zones restack among zones, other nodes among other nodes", () => {
  const nodes = [
    zoneRecord("z1", 0, 0, { zIndex: 2 }),
    zoneRecord("z2", 0, 0),
    { ...childRecord("a", undefined, 0, 0), zIndex: -5 },
    childRecord("b", undefined, 0, 0),
  ] as unknown as AnyNode[]
  const layers = restackLayers(nodes, new Set(["z2", "b"]), "front")
  assert.equal(layers.get("z2"), 3)
  assert.equal(layers.get("b"), 1)
})

check("the spec prompt lists zones, where components run, and notes by tone", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      zoneRecord("vpc", 0, 0, { data: { label: "Prod VPC", zoneKind: "vpc", color: "blue" } }),
      zoneRecord("private", 10, 40, { parentId: "vpc", data: { label: "", zoneKind: "subnet-private", color: "teal" } }),
      { ...childRecord("api", "private", 20, 20), data: { label: "Orders API", color: "blue", shape: "rectangle", kind: "service" } },
      { id: "d", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Use Postgres:\nwe need joins", tone: "decision" } },
      { id: "t", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Eventual consistency for search", tone: "tradeoff" } },
      { id: "r", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Single region", tone: "risk" } },
      { id: "e", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "  ", tone: "info" } },
      { id: "title", type: "canvasText", position: { x: 0, y: 0 }, data: { text: "Checkout flow — v2" } },
    ],
    edges: [],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, [])
  assert.match(text, /Components \(1\):/)
  assert.match(text, /"Orders API": kind: Service .*; in unnamed private subnet "private" › "Prod VPC" \(VPC\)/)
  assert.match(text, /Zones \(2\):/)
  assert.match(text, /- "Prod VPC" \(VPC\): holds unnamed private subnet "private"/)
  assert.match(text, /, inside "Prod VPC" \(VPC\): holds "Orders API"/)
  assert.match(text, /Notes \(3\):/)
  assert.match(text, /- decision: "Use Postgres: we need joins"/)
  assert.match(text, /- trade-off: "Eventual consistency for search"/)
  assert.match(text, /- risk: "Single region"/)
  assert.match(text, /Free texts \(1\):\n- "Checkout flow — v2"/)
  // The spec has a decisions and trade-offs section in both languages.
  assert.ok(SPEC_SECTIONS.en.includes("Decisions and trade-offs"))
  assert.equal(SPEC_SECTIONS.en.length, SPEC_SECTIONS.fr.length)
})

check("zone kinds and note tones have messages in both languages", () => {
  for (const messages of [enMessages, frMessages]) {
    for (const kind of ["region", "availability-zone", "vpc", "subnet-public", "subnet-private", "cluster", "tier", "trust-boundary", "group"]) {
      assert.ok((messages.canvas.zone.kinds as Record<string, string>)[kind], kind)
    }
    for (const tone of ["info", "tradeoff", "risk", "decision"]) {
      assert.ok((messages.canvas.note.tones as Record<string, string>)[tone], tone)
    }
  }
})

console.log(`\n${checks} canvas snapshot checks passed.`)
