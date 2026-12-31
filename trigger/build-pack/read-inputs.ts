import { LiveblocksError } from "@liveblocks/node"
import { logger } from "@trigger.dev/sdk"

import { AI_CHAT_FEED_ID } from "@/lib/ai-agent"
import { packDesignsOf, type PackDesigns } from "@/lib/lld/pack"
import { readLatestDesigns, readLatestFlowSet } from "@/lib/lld/records"
import { MAX_SPEC_CHAT_MESSAGES } from "@/lib/spec-input"
import { openSpecMarkdown } from "@/lib/spec-storage"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"
import { parseAiChatMessage, type AiChatMessage } from "@/types/tasks"

import { getTaskLiveblocks } from "../design/liveblocks-client"
import { getTaskPrisma } from "../spec/prisma"

// What a build pack run reads besides the canvas (spec 46): the project's
// name, the room's AI chat and the latest technical spec.

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The project's name, or null when the project is gone. */
export async function readProjectName(projectId: string): Promise<string | null> {
  const project = await getTaskPrisma().project.findUnique({
    where: { id: projectId },
    select: { name: true },
  })
  return project?.name ?? null
}

/**
 * The room's AI chat, oldest first (server order), at most the spec's 200
 * messages; empty when the room has no chat yet. Every message is
 * validated: feed data comes from any participant.
 */
export async function readRoomChat(roomId: string): Promise<AiChatMessage[]> {
  try {
    const { data } = await getTaskLiveblocks().getFeedMessages({ roomId, feedId: AI_CHAT_FEED_ID })
    return [...data]
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
      .flatMap((message) => {
        const parsed = parseAiChatMessage(message.data)
        return parsed ? [parsed] : []
      })
      .slice(-MAX_SPEC_CHAT_MESSAGES)
  } catch (error) {
    // 404: the chat feed is created by the first message.
    if (error instanceof LiveblocksError && error.status === 404) return []
    throw error
  }
}

/**
 * The project's latest technical spec, or null when there is none. A spec
 * that cannot be read is left out (logged): the pack is written without it.
 */
export async function readLatestSpec(projectId: string): Promise<string | null> {
  const spec = await getTaskPrisma().projectSpec.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, filePath: true },
  })
  if (!spec) return null
  try {
    const stream = await openSpecMarkdown(spec.filePath)
    if (!stream) return null
    const markdown = (await new Response(stream).text()).trim()
    return markdown || null
  } catch (error) {
    logger.warn("Reading the latest spec failed; writing the pack without it", {
      projectId,
      specId: spec.id,
      error: errorMessage(error),
    })
    return null
  }
}

/**
 * The project's low-level designs (spec 53) for the components on this
 * canvas, or null when there is none. Designs that cannot be read are left
 * out (logged): the pack and the spec are written without them.
 */
export async function readPackDesigns(
  projectId: string,
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): Promise<PackDesigns | null> {
  try {
    const prisma = getTaskPrisma()
    const [latest, flows] = await Promise.all([readLatestDesigns(prisma, projectId), readLatestFlowSet(prisma, projectId)])
    return packDesignsOf(nodes, edges, latest, flows)
  } catch (error) {
    logger.warn("Reading the low-level designs failed; writing without them", {
      projectId,
      error: errorMessage(error),
    })
    return null
  }
}
