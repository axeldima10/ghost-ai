import { GRID_X, GRID_Y } from "@/lib/canvas-layout"
import { DEFAULT_NOTE_WIDTH } from "@/lib/canvas-nodes"
import { groupIntoZone, normalizeHierarchy, withPlacement } from "@/lib/canvas-zones"
import { componentKindOf } from "@/lib/system-components"
import type { CanvasTemplate } from "@/lib/starter-templates/types"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  type CanvasEdge,
  type CanvasNode,
  type ComponentKind,
  type ComponentNode,
  type EdgeArrowheads,
  type EdgeFlow,
  type NodeColor,
  type NoteNode,
  type NoteTone,
  type ZoneKind,
} from "@/types/canvas"

/*
 * Helpers that keep the template files readable. Positions are grid cells
 * (`TEMPLATE_GRID_X` × `GRID_Y`, fractions allowed); every text is a message key
 * under the template's `canvas` messages (see `CanvasTemplate`).
 */

/**
 * The templates' grid: wider than the canvas grid, so a connection between
 * two neighbouring columns (1.5 cells apart) has room for its label on the
 * line (spec 38a).
 */
export const TEMPLATE_GRID_X = GRID_X + 60
const TEMPLATE_GRID_Y = GRID_Y

/** A grid cell: `[column, row]`. */
export type Cell = readonly [col: number, row: number]

interface ComponentOptions {
  /** Technology ID from `lib/technologies.ts`. */
  tech?: string
  /**
   * Whether the component has a one-line description, under the message
   * key `<id>Detail` (shown when there is no technology).
   */
  detail?: boolean
}

/**
 * A catalog component centered on `cell`, with its kind's shape, color and
 * size. Its label is the message key `<id>`.
 */
export function component(
  id: string,
  kind: ComponentKind,
  [col, row]: Cell,
  { tech, detail }: ComponentOptions = {},
): ComponentNode {
  const definition = componentKindOf(kind)
  const { width, height } = definition.size
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: col * TEMPLATE_GRID_X - width / 2, y: row * TEMPLATE_GRID_Y - height / 2 },
    width,
    height,
    data: {
      label: id,
      color: definition.color,
      shape: definition.shape,
      kind,
      ...(tech && { tech }),
      ...(detail && { description: `${id}Detail` }),
    },
  }
}

/** Width of the templates' notes: a bit wider than a new note, for longer text. */
const TEMPLATE_NOTE_WIDTH = DEFAULT_NOTE_WIDTH + 40

/**
 * A note whose top edge is centered on `cell`. Its text is the message key
 * `<id>`; its height follows the text, so it is not stored.
 */
export function note(id: string, tone: NoteTone, [col, row]: Cell): NoteNode {
  return {
    id,
    type: CANVAS_NOTE_TYPE,
    position: { x: col * TEMPLATE_GRID_X - TEMPLATE_NOTE_WIDTH / 2, y: row * TEMPLATE_GRID_Y },
    width: TEMPLATE_NOTE_WIDTH,
    data: { text: id, tone },
  }
}

/** A connection: the action (message key), how and over what. */
export interface Link {
  source: string
  target: string
  /** Message key of the action ("writes orders"). */
  label: string
  flow: EdgeFlow
  /** Protocol preset ID (`lib/edge-protocols.ts`) or a short name. */
  protocol: string
  /** Message key of a small annotation ("only on a miss"). */
  note?: string
  /** Arrowheads, when the flow's default is not what the diagram means. */
  arrowheads?: EdgeArrowheads
}

/** A boundary around components (or inner zones), drawn by `groupIntoZone`. */
export interface Zone {
  /** Its ID, also the message key of its title. */
  id: string
  zoneKind: ZoneKind
  members: readonly string[]
  color: NodeColor
}

/**
 * Builds a template: connections get the sides that face each other, then
 * zones are wrapped around their members (list inner zones first) with the
 * same padding as Ctrl/Cmd+G, and notes stay at the top level.
 */
export function defineTemplate(
  meta: Omit<CanvasTemplate, "nodes" | "edges">,
  parts: {
    components: ComponentNode[]
    links: Link[]
    zones?: Zone[]
    notes: NoteNode[]
  },
): CanvasTemplate {
  const byId = new Map(parts.components.map((node) => [node.id, node]))
  const edges = parts.links.map((link): CanvasEdge => {
    const source = byId.get(link.source)
    const target = byId.get(link.target)
    if (!source || !target) {
      throw new Error(`Template ${meta.id}: unknown connection ${link.source} → ${link.target}`)
    }
    // Both ends automatic (spec 50): they face each other and spread
    // along shared sides, so lines never leave a node on one trunk.
    return {
      id: `${link.source}->${link.target}`,
      type: CANVAS_EDGE_TYPE,
      source: link.source,
      target: link.target,
      sourceHandle: null,
      targetHandle: null,
      data: {
        label: link.label,
        flow: link.flow,
        protocol: link.protocol,
        ...(link.note && { note: link.note }),
        ...(link.arrowheads && { arrowheads: link.arrowheads }),
      },
    }
  })

  let nodes: CanvasNode[] = [...parts.components]
  for (const zone of parts.zones ?? []) {
    const grouped = groupIntoZone(nodes, new Set(zone.members))
    if (!grouped) throw new Error(`Template ${meta.id}: zone ${zone.id} cannot be drawn`)
    const placements = new Map(grouped.placements.map((placement) => [placement.id, placement]))
    nodes = [
      ...nodes.map((node) => {
        const placement = placements.get(node.id)
        return placement ? withPlacement(node, { ...placement, parentId: zone.id }) : node
      }),
      {
        ...grouped.zone,
        id: zone.id,
        data: { label: zone.id, zoneKind: zone.zoneKind, color: zone.color },
      },
    ]
  }

  return { ...meta, nodes: normalizeHierarchy([...nodes, ...parts.notes]), edges }
}
