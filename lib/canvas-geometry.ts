import { edgeArrowheadsOf, edgeRoutingOf } from "@/lib/edge-style"
import { outlineOf, type Box, type GeometryEdge, type GeometryNode } from "@/lib/edge-geometry"
import { zoneTitleBox } from "@/lib/edge-label-layout"
import { iconTileSize } from "@/lib/node-appearance"
import {
  CANVAS_NODE_TYPE,
  CANVAS_ZONE_TYPE,
  type CanvasEdge,
  type CanvasNodeData,
  type CanvasZoneData,
} from "@/types/canvas"

/**
 * What the edge layout (spec 50) needs from canvas items, shared by the
 * editor (measured nodes) and the code that has only stored nodes (the
 * design review, `canvas:check`).
 */

/** The box ends attach to in the icon display: the tile at the top (37a). */
function iconTileBox(box: Box): Box {
  const side = iconTileSize(box.width, box.height)
  return { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side }
}

/** A node in flow coordinates, for the edge layout. */
export function geometryNodeOf(id: string, type: string | undefined, data: unknown, box: Box): GeometryNode {
  if (type === CANVAS_NODE_TYPE) {
    const component = data as CanvasNodeData
    const icon = component.kind !== undefined && component.display === "icon"
    return {
      id,
      box,
      ...(icon && { attach: iconTileBox(box) }),
      outline: icon ? "rect" : outlineOf(component.shape),
      obstacle: true,
    }
  }
  if (type === CANVAS_ZONE_TYPE) {
    // Lines cross zones, but not their title.
    const label = (data as CanvasZoneData).label ?? ""
    return { id, box, outline: "rect", obstacle: false, ...(label.trim() && { title: zoneTitleBox(box, label) }) }
  }
  // Notes and text are in the way like components.
  return { id, box, outline: "rect", obstacle: true }
}

/** What the edge layout needs from a canvas edge. */
export function geometryEdgeOf(edge: CanvasEdge): GeometryEdge {
  const data = edge.data
  const heads = edgeArrowheadsOf(data)
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    sourceAnchor: data?.sourceAnchor,
    targetAnchor: data?.targetAnchor,
    routing: edgeRoutingOf(data),
    bend: data?.bend,
    headAtSource: heads.start !== "none",
    headAtTarget: heads.end !== "none",
  }
}
