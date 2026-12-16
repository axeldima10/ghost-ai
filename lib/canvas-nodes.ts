import { newElementFont } from "@/lib/canvas-fonts"
import type { Point } from "@/lib/canvas-layout"
import { createNodeId, type ShapeSize } from "@/lib/canvas-shapes"
import {
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  CANVAS_TEXT_TYPE,
  CANVAS_ZONE_TYPE,
  DEFAULT_NODE_COLOR,
  DEFAULT_NOTE_TONE,
  DEFAULT_ZONE_KIND,
  NOTE_TONES,
  ZONE_KINDS,
  type CanvasNode,
  type ComponentNode,
  type NoteNode,
  type NoteTone,
  type TextNode,
  type ZoneKind,
  type ZoneNode,
} from "@/types/canvas"

/**
 * The node types of spec 40 (zones, notes, free text) beside components:
 * type guards, default sizes and how new ones are made.
 */

/** Only the `type` is needed to tell nodes apart. */
type Typed = Pick<CanvasNode, "type">

export function isComponentNode<T extends Typed>(node: T): node is T & ComponentNode {
  return node.type === CANVAS_NODE_TYPE
}

export function isZoneNode<T extends Typed>(node: T): node is T & ZoneNode {
  return node.type === CANVAS_ZONE_TYPE
}

export function isNoteNode<T extends Typed>(node: T): node is T & NoteNode {
  return node.type === CANVAS_NOTE_TYPE
}

export function isTextNode<T extends Typed>(node: T): node is T & TextNode {
  return node.type === CANVAS_TEXT_TYPE
}

export function isZoneKind(value: unknown): value is ZoneKind {
  return ZONE_KINDS.some((kind) => kind === value)
}

export function isNoteTone(value: unknown): value is NoteTone {
  return NOTE_TONES.some((tone) => tone === value)
}

/**
 * Network boundaries are drawn with a dashed border, groupings (cluster,
 * tier, group) with a solid one.
 */
export function isNetworkZone(kind: ZoneKind): boolean {
  return kind !== "cluster" && kind !== "tier" && kind !== "group"
}

/** Size of a zone made from the library. */
export const DEFAULT_ZONE_SIZE: ShapeSize = { width: 480, height: 320 }

/** Smallest size a zone can be resized to. */
export const MIN_ZONE_SIZE: ShapeSize = { width: 160, height: 100 }

/** Width of a new note; its height follows its text. */
export const DEFAULT_NOTE_WIDTH = 200

/** Width of new free text; its height follows its text. */
export const DEFAULT_TEXT_WIDTH = 320

/** Narrowest a note or free text can be resized to. */
export const MIN_TEXT_WIDTH = 80

/**
 * Height used for layout before a note or a text has been measured (their
 * height is never stored: it follows the text).
 */
export const ESTIMATED_TEXT_HEIGHT = 48

/**
 * A note's height for layout where it cannot be measured (the design agent
 * runs on a server): its tag line, then its text wrapped at about 22
 * characters per line in a 200px note (14px font, a bit more for Excalifont),
 * plus padding. Errs on the tall side.
 */
export function estimateNoteHeight(text: string, width: number = DEFAULT_NOTE_WIDTH): number {
  const charsPerLine = Math.max(8, Math.floor(((width - 26) / DEFAULT_NOTE_WIDTH) * 25))
  const lines = text
    .split("\n")
    .reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0)
  return Math.ceil((44 + lines * 20) / 20) * 20
}

/** A new, empty zone of the default size, centered on `center`. */
export function createZoneNode(
  center: Point,
  size: ShapeSize = DEFAULT_ZONE_SIZE,
  kind: ZoneKind = DEFAULT_ZONE_KIND,
): ZoneNode {
  return {
    id: createNodeId("zone"),
    type: CANVAS_ZONE_TYPE,
    position: { x: center.x - size.width / 2, y: center.y - size.height / 2 },
    width: size.width,
    height: size.height,
    data: { label: "", zoneKind: kind, color: DEFAULT_NODE_COLOR, ...newElementFont() },
  }
}

/** A new, empty note whose top-left corner is near `point` (centered on x). */
export function createNoteNode(point: Point, tone: NoteTone = DEFAULT_NOTE_TONE): NoteNode {
  return {
    id: createNodeId("note"),
    type: CANVAS_NOTE_TYPE,
    position: { x: point.x - DEFAULT_NOTE_WIDTH / 2, y: point.y - ESTIMATED_TEXT_HEIGHT / 2 },
    width: DEFAULT_NOTE_WIDTH,
    data: { text: "", tone, ...newElementFont() },
  }
}

/** New, empty free text starting at `point` (its first line on the point). */
export function createTextNode(point: Point): TextNode {
  return {
    id: createNodeId("text"),
    type: CANVAS_TEXT_TYPE,
    position: { x: point.x, y: point.y - ESTIMATED_TEXT_HEIGHT / 2 },
    width: DEFAULT_TEXT_WIDTH,
    data: { text: "", ...newElementFont() },
  }
}

/** Data-transfer type of a zone dragged from the library's Layout section. */
export const ZONE_DRAG_MIME = "application/x-ghost-zone"

/** A prefix for a copy's ID: the kind, the shape or the node type. */
export function nodeIdPrefix(node: CanvasNode): string {
  if (isComponentNode(node)) return node.data.kind ?? node.data.shape
  if (isZoneNode(node)) return "zone"
  if (isNoteNode(node)) return "note"
  return "text"
}
