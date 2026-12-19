import type { Edge, Node } from "@xyflow/react"

/**
 * Node palette names. Each name is drawn with a fill, a stroke and a text
 * color per theme, defined as CSS variables in `app/globals.css`
 * (`--node-<name>-fill`, `-stroke`, `-text`; see `lib/node-colors.ts`).
 * The first entry is the default.
 */
export const NODE_COLOR_NAMES = [
  "neutral",
  "blue",
  "purple",
  "orange",
  "red",
  "pink",
  "green",
  "teal",
] as const

/** A node color: one of the palette names. */
export type NodeColor = (typeof NODE_COLOR_NAMES)[number]

export const DEFAULT_NODE_COLOR: NodeColor = NODE_COLOR_NAMES[0]

/**
 * Before spec 36 a node stored the dark fill of its palette entry. Rooms and
 * saved canvases may still hold these values; readers map them to names with
 * `toNodeColorName` (`lib/node-colors.ts`). Never write them.
 */
export const LEGACY_NODE_FILLS = {
  neutral: "#1F1F1F",
  blue: "#10233D",
  purple: "#2E1938",
  orange: "#331B00",
  red: "#3C1618",
  pink: "#3A1726",
  green: "#0F2E18",
  teal: "#062822",
} as const satisfies Record<NodeColor, string>

export type LegacyNodeFill = (typeof LEGACY_NODE_FILLS)[NodeColor]

/** Supported node shapes. The first entry is the default. */
export const NODE_SHAPES = [
  "rectangle",
  "diamond",
  "circle",
  "pill",
  "cylinder",
  "hexagon",
  // A horizontal cylinder: message queues, streams and topics (since 37).
  "queue",
] as const

export type NodeShape = (typeof NODE_SHAPES)[number]

export const DEFAULT_NODE_SHAPE: NodeShape = NODE_SHAPES[0]

/**
 * What a node is, as a system design component (since 37). Each kind has a
 * name, category, default shape, color, size and icon in the catalog
 * (`lib/system-components.ts`). Nodes without a kind are plain shapes.
 */
export const COMPONENT_KINDS = [
  // Clients
  "web-app",
  "mobile-app",
  "desktop-app",
  "user",
  "admin",
  // Edge and network
  "dns",
  "cdn",
  "load-balancer",
  "api-gateway",
  "reverse-proxy",
  "firewall",
  "vpn",
  // Compute
  "service",
  "function",
  "worker",
  "cron-job",
  "container",
  // Data
  "sql-database",
  "nosql-database",
  "cache",
  "search-index",
  "object-storage",
  "data-warehouse",
  "file-system",
  // Messaging
  "message-queue",
  "event-stream",
  "pubsub-topic",
  "webhook",
  // Platform
  "auth-provider",
  "secrets-manager",
  "monitoring",
  "logging",
  "feature-flags",
  // External
  "third-party-api",
  "payment-provider",
  "messaging-provider",
] as const

export type ComponentKind = (typeof COMPONENT_KINDS)[number]

/**
 * Label text sizes (since 39): small, medium (the default, never stored) and
 * large. The label still scales with the node within each size.
 */
export const NODE_TEXT_SIZES = ["s", "m", "l"] as const

export type NodeTextSize = (typeof NODE_TEXT_SIZES)[number]

export const DEFAULT_NODE_TEXT_SIZE: NodeTextSize = "m"

/**
 * How a component is drawn (since 37a): `shape` (the default, never
 * stored) is its shape with the icon inside; `icon` is a tile holding a
 * large icon or logo, with the label underneath. Only nodes with a kind can
 * be shown as an icon.
 */
export const NODE_DISPLAYS = ["shape", "icon"] as const

export type NodeDisplay = (typeof NODE_DISPLAYS)[number]

export const DEFAULT_NODE_DISPLAY: NodeDisplay = "shape"

/** Longest `tech` a node may hold (a catalog ID or free text). */
export const MAX_NODE_TECH_LENGTH = 40

/** Longest `description` a node may hold. */
export const MAX_NODE_DESCRIPTION_LENGTH = 80

/** React Flow `type` of a component (any shape, with or without a kind). */
export const CANVAS_NODE_TYPE = "canvasNode"

/**
 * React Flow `type` of a zone (since 40): a boundary showing where
 * components run. Other nodes inside it are its children (`parentId`).
 */
export const CANVAS_ZONE_TYPE = "canvasZone"

/** React Flow `type` of a sticky note explaining a decision (since 40). */
export const CANVAS_NOTE_TYPE = "canvasNote"

/** React Flow `type` of free text on the canvas, such as a title (since 40). */
export const CANVAS_TEXT_TYPE = "canvasText"

/** Every node type the canvas stores. */
export const CANVAS_NODE_TYPES = [
  CANVAS_NODE_TYPE,
  CANVAS_ZONE_TYPE,
  CANVAS_NOTE_TYPE,
  CANVAS_TEXT_TYPE,
] as const

/** React Flow `type` of every edge on the canvas. */
export const CANVAS_EDGE_TYPE = "canvasEdge"

/**
 * Font families an element can use (spec 50), as in Excalidraw: hand-drawn
 * (Excalifont), normal (Geist) and code (Geist Mono). Without one, an
 * element follows the canvas style: Sketch is `hand`, Clean is `normal`.
 */
export const CANVAS_FONTS = ["hand", "normal", "code"] as const

export type CanvasFont = (typeof CANVAS_FONTS)[number]

/**
 * Data carried by a canvas node. A `type` alias, not an interface: it is
 * synced through Liveblocks Storage, which needs JSON-compatible types.
 */
export type CanvasNodeData = {
  label: string
  /**
   * A palette name. Live rooms may still hold a legacy fill hex written
   * before spec 36: read it through `toNodeColorName`.
   */
  color: NodeColor | LegacyNodeFill
  shape: NodeShape
  /** What the component is; absent on plain shapes (since 37). */
  kind?: ComponentKind
  /**
   * The technology implementing it: a catalog ID (`lib/technologies.ts`,
   * e.g. `redis`) or free text, at most `MAX_NODE_TECH_LENGTH` characters.
   */
  tech?: string
  /**
   * One line of detail ("TTL 10 s", "topic: orders"), shown as the subtitle
   * when there is no tech; at most `MAX_NODE_DESCRIPTION_LENGTH` characters.
   */
  description?: string
  /** How a component is drawn; its shape when absent (since 37a). */
  display?: NodeDisplay
  /** Label size; medium when absent (since 39). */
  textSize?: NodeTextSize
  /**
   * Locked nodes cannot be moved, resized, renamed, restyled or deleted until
   * unlocked (since 39). Stored only when true.
   */
  locked?: boolean
  /** Font family; follows the canvas style when absent (since 50). */
  font?: CanvasFont
}

/** A component: a shape, possibly a system component with a kind. */
export type ComponentNode = Node<CanvasNodeData, typeof CANVAS_NODE_TYPE>

/**
 * What a zone stands for (since 40). Network boundaries (region,
 * availability zone, VPC, subnets, trust boundary) have a dashed border;
 * groupings (cluster, tier, group) a solid one.
 */
export const ZONE_KINDS = [
  "region",
  "availability-zone",
  "vpc",
  "subnet-public",
  "subnet-private",
  "cluster",
  "tier",
  "trust-boundary",
  "group",
] as const

export type ZoneKind = (typeof ZONE_KINDS)[number]

/** The kind of a zone made from the library or by grouping. */
export const DEFAULT_ZONE_KIND: ZoneKind = "group"

/** Longest zone title. */
export const MAX_ZONE_LABEL_LENGTH = 60

/**
 * Most levels of zones inside zones (since 40): a zone in a zone in a zone.
 * Any node has at most this many zones above it.
 */
export const MAX_ZONE_DEPTH = 3

/** Data carried by a zone. A `type` alias for Liveblocks Storage. */
export type CanvasZoneData = {
  /** Title shown in the zone's tag; "" shows the kind's name. */
  label: string
  zoneKind: ZoneKind
  /** A palette name; the zone is drawn in a very light tint of it. */
  color: NodeColor
  /** Font of the title; follows the canvas style when absent (since 50). */
  font?: CanvasFont
}

export type ZoneNode = Node<CanvasZoneData, typeof CANVAS_ZONE_TYPE>

/**
 * What a note says (since 40), each with its color and icon: `info`
 * (neutral), `tradeoff` (amber), `risk` (red), `decision` (violet).
 */
export const NOTE_TONES = ["info", "tradeoff", "risk", "decision"] as const

export type NoteTone = (typeof NOTE_TONES)[number]

export const DEFAULT_NOTE_TONE: NoteTone = "info"

/** Longest text a note or a free text may hold. */
export const MAX_NOTE_TEXT_LENGTH = 500

/** Data carried by a note. A `type` alias for Liveblocks Storage. */
export type CanvasNoteData = {
  text: string
  tone: NoteTone
  /** Font family; follows the canvas style when absent (since 50). */
  font?: CanvasFont
}

export type NoteNode = Node<CanvasNoteData, typeof CANVAS_NOTE_TYPE>

/** Data carried by free text. A `type` alias for Liveblocks Storage. */
export type CanvasTextData = {
  text: string
  /** Font family; follows the canvas style when absent (since 50). */
  font?: CanvasFont
}

export type TextNode = Node<CanvasTextData, typeof CANVAS_TEXT_TYPE>

/**
 * Any node on the canvas: a component, a zone, a note or free text. Any of
 * them may sit in a zone (`parentId`, position relative to the zone).
 */
export type CanvasNode = ComponentNode | ZoneNode | NoteNode | TextNode

/**
 * How two components talk (since 38). Each flow has a default stroke and
 * arrowheads (`lib/edge-style.ts`): sync solid, async dashed, stream dashed
 * and animated, replication dotted and double-headed, dependency dotted.
 */
export const EDGE_FLOWS = [
  "sync",
  "async",
  "stream",
  "replication",
  "dependency",
] as const

export type EdgeFlow = (typeof EDGE_FLOWS)[number]

/** How an edge's path is drawn. The first entry is the default. */
export const EDGE_ROUTINGS = ["elbow", "curved", "straight"] as const

export type EdgeRouting = (typeof EDGE_ROUTINGS)[number]

export const DEFAULT_EDGE_ROUTING: EdgeRouting = EDGE_ROUTINGS[0]

/** Stroke patterns. Without an explicit stroke, the flow decides. */
export const EDGE_STROKES = ["solid", "dashed", "dotted"] as const

export type EdgeStroke = (typeof EDGE_STROKES)[number]

/** What an edge end can be drawn with. */
export const ARROW_HEADS = ["none", "arrow", "triangle", "dot", "bar"] as const

export type ArrowHead = (typeof ARROW_HEADS)[number]

/** Arrowheads at the source (`start`) and target (`end`) ends. */
export type EdgeArrowheads = {
  start: ArrowHead
  end: ArrowHead
}

/** Longest `protocol` an edge may hold (a preset ID or free text). */
export const MAX_EDGE_PROTOCOL_LENGTH = 24

/** A side of a node's box, which is also the ID of its connection handle. */
export const EDGE_SIDES = ["top", "right", "bottom", "left"] as const

export type EdgeSide = (typeof EDGE_SIDES)[number]

/**
 * A fixed connection end (spec 50): a point on a node's outline, given as
 * the side of its box and a position along that side (0 = start, 1 = end,
 * left to right or top to bottom). Ends without one are automatic.
 */
export type EdgeAnchor = {
  side: EdgeSide
  at: number
}

/**
 * A path the user shaped (spec 50), relative to the midpoint of the two
 * ends so it keeps its shape when they move. Elbow: the first inner segment
 * sits `value` away on `axis` (`x` for a vertical segment, `y` for a
 * horizontal one). Curved: the curve passes through midpoint + (x, y).
 */
export type EdgeBend =
  | { axis: "x" | "y"; value: number }
  | { axis: "xy"; x: number; y: number }

/**
 * Where the user put a label (spec 50): `at` along the path (0 to 1, by
 * length) and `offset` from that point, in canvas units; (0, 0) on the line.
 * Labels without one are placed automatically (spec 38a).
 */
export type EdgeLabelPosition = {
  at: number
  offset: { x: number; y: number }
}

/** Longest `note` an edge may hold. */
export const MAX_EDGE_NOTE_LENGTH = 40

/**
 * Data carried by a canvas edge. A `type` alias for Liveblocks Storage.
 * `label` is the action, written as a verb ("writes orders"); "" when
 * unlabeled. Edges created before labels existed have no `data`; treat that
 * as an empty label. The other fields are optional (since 38): edges without
 * them render as before (elbow, solid, arrow at the target).
 */
export type CanvasEdgeData = {
  label: string
  /** How the two components talk. */
  flow?: EdgeFlow
  /**
   * A preset ID (`lib/edge-protocols.ts`, e.g. `grpc`) or free text, at most
   * `MAX_EDGE_PROTOCOL_LENGTH` characters.
   */
  protocol?: string
  /** Path style; `elbow` (smooth-step) when absent. */
  routing?: EdgeRouting
  /** Explicit stroke; derived from `flow` when absent. */
  stroke?: EdgeStroke
  /** Explicit arrowheads; derived from `flow` when absent. */
  arrowheads?: EdgeArrowheads
  /**
   * A small annotation ("≈ 12 ms", "5k req/s", "only on a miss"), at most
   * `MAX_EDGE_NOTE_LENGTH` characters.
   */
  note?: string
  /** Fixed ends on the outlines; automatic when absent (since 50). */
  sourceAnchor?: EdgeAnchor
  targetAnchor?: EdgeAnchor
  /** The path as the user shaped it (since 50). */
  bend?: EdgeBend
  /** The label as the user placed it (since 50). */
  labelPosition?: EdgeLabelPosition
  /** Font of the label; follows the canvas style when absent (since 50). */
  font?: CanvasFont
}

export type CanvasEdge = Edge<CanvasEdgeData, typeof CANVAS_EDGE_TYPE>

/**
 * A saved copy of the canvas: what autosave writes to Vercel Blob and what
 * the editor loads back into an empty room.
 */
export interface CanvasSnapshot {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}
