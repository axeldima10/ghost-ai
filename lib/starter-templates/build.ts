import { GRID_X, GRID_Y } from "@/lib/canvas-layout"
import { DEFAULT_NOTE_WIDTH } from "@/lib/canvas-nodes"
import { ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { groupIntoZone, normalizeHierarchy, withPlacement } from "@/lib/canvas-zones"
import { componentKindOf } from "@/lib/system-components"
import { applyStack, linkId } from "@/lib/starter-templates/apply-stack"
import type { TemplateSlot } from "@/lib/starter-templates/stacks"
import type { CanvasTemplate, Link } from "@/lib/starter-templates/types"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  type CanvasEdge,
  type CanvasNode,
  type ComponentKind,
  type ComponentNode,
  type NodeColor,
  type NoteNode,
  type NoteTone,
  type ZoneKind,
} from "@/types/canvas"

/*
 * Helpers that keep the template files readable. Positions are grid cells
 * (`TEMPLATE_GRID_X` × `GRID_Y`, fractions allowed); every sentence is a message key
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
  /** What the stack replaces it with (spec 51). */
  slot?: TemplateSlot
  /** A fixed technology ID from `lib/technologies.ts`: part of the lesson. */
  tech?: string
  /**
   * Whether the component has a one-line description, under the message
   * key `<id>Detail` (shown on the canvas when there is no technology,
   * always in the properties panel).
   */
  detail?: boolean
}

/** A declared component: its node and, when replaceable, its slot. */
export interface TemplateComponent {
  node: ComponentNode
  slot?: TemplateSlot
}

/**
 * A catalog component centered on `cell`, drawn as its icon with its kind's
 * color. Its label is the message key `<id>`.
 */
export function component(
  id: string,
  kind: ComponentKind,
  [col, row]: Cell,
  { slot, tech, detail }: ComponentOptions = {},
): TemplateComponent {
  const definition = componentKindOf(kind)
  const { width, height } = ICON_NODE_SIZE
  const node: ComponentNode = {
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
      display: "icon",
    },
  }
  return { node, ...(slot && { slot }) }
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
 * same padding as Ctrl/Cmd+G, and notes stay at the top level. The result is
 * in the template's recommended stack.
 */
export function defineTemplate(
  meta: Omit<CanvasTemplate, "nodes" | "edges" | "slots" | "links">,
  parts: {
    components: TemplateComponent[]
    links: Link[]
    zones?: Zone[]
    notes: NoteNode[]
  },
): CanvasTemplate {
  const components = parts.components.map(({ node }) => node)
  const byId = new Map(components.map((node) => [node.id, node]))
  const edges = parts.links.map((link): CanvasEdge => {
    const source = byId.get(link.source)
    const target = byId.get(link.target)
    if (!source || !target) {
      throw new Error(`Template ${meta.id}: unknown connection ${link.source} → ${link.target}`)
    }
    // Both ends automatic (spec 50): they face each other and spread
    // along shared sides, so lines never leave a node on one trunk.
    return {
      id: linkId(link),
      type: CANVAS_EDGE_TYPE,
      source: link.source,
      target: link.target,
      sourceHandle: null,
      targetHandle: null,
      data: {
        // The request and protocol come from `applyStack` below.
        label: "",
        flow: link.flow,
        note: link.note,
        ...(link.arrowheads && { arrowheads: link.arrowheads }),
      },
    }
  })

  let nodes: CanvasNode[] = [...components]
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

  const slots = Object.fromEntries(
    parts.components.flatMap(({ node, slot }) => (slot ? [[node.id, slot] as const] : [])),
  )
  return applyStack(
    { ...meta, nodes: normalizeHierarchy([...nodes, ...parts.notes]), edges, slots, links: parts.links },
    meta.stack,
  )
}
