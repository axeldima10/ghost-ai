import "server-only"

import { mutateFlow } from "@liveblocks/react-flow/node"

import { getLiveblocks } from "@/lib/liveblocks"
import { toProjectSlug } from "@/lib/project-slug"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

// Server helpers of the low-level design routes (spec 53).

/**
 * The room's live canvas (nodes and edges), read without changing anything,
 * as the tasks do. The routes decide which components a run designs and
 * whether a component is still on the canvas from it, not from the client.
 */
export async function readRoomCanvas(roomId: string): Promise<{ nodes: CanvasNode[]; edges: CanvasEdge[] }> {
  let snapshot = { nodes: [] as CanvasNode[], edges: [] as CanvasEdge[] }
  await mutateFlow<CanvasNode, CanvasEdge>({ client: getLiveblocks(), roomId }, (flow) => {
    snapshot = { nodes: [...flow.nodes], edges: [...flow.edges] }
  })
  return snapshot
}

/** `{project}-lld-{component}-{yyyy-mm-dd}.md` (one component) or `{project}-lld-{yyyy-mm-dd}.md` (all), ASCII only. */
export function designFileName(projectName: string, date: Date, componentName?: string): string {
  const slug = toProjectSlug(projectName) || "project"
  const component = componentName ? `-${toProjectSlug(componentName) || "component"}` : ""
  return `${slug}-lld${component}-${date.toISOString().slice(0, 10)}.md`
}

export const MARKDOWN_HEADERS = {
  "Content-Type": "text/markdown; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const
