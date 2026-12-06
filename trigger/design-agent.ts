import { logger, task } from "@trigger.dev/sdk"
import { APICallError, generateText, isStepCount, RetryError } from "ai"

import { aiModel } from "@/lib/ai-model"
import { centerOfBox, type Point } from "@/lib/canvas-layout"
import type { Locale } from "@/lib/i18n/config"
import { isComponentNode } from "@/lib/canvas-nodes"
import { readHierarchy } from "@/lib/canvas-zones"
import type { CanvasNode } from "@/types/canvas"
import { MAX_STATUS_TEXT_LENGTH } from "@/types/tasks"

import { AgentPresence } from "./design/agent-presence"
import {
  createCanvasTools,
  createTally,
  describeCanvas,
  readCanvas,
  type DesignTally,
} from "./design/canvas-tools"
import { designInstructions, designPrompt } from "./design/instructions"
import { StatusFeed, type StatusUpdate } from "./design/status-feed"

export const DESIGN_AGENT_TASK_ID = "design-agent"

/** What `POST /api/ai/design` sends to the design task. */
export interface DesignAgentPayload {
  prompt: string
  /** Liveblocks room ID of the canvas to design on (= project ID). */
  roomId: string
  /**
   * Language of the labels and summary the model writes; English when
   * absent (runs started before languages existed).
   */
  locale?: Locale
}

/** What a finished run returns (visible to whoever follows the run). */
export interface DesignAgentOutput extends DesignTally {
  /** The model's own summary of what it changed. */
  summary: string
}

/**
 * Most model calls per run. Each step is one call that may make several tool
 * calls, so this bounds both cost and runtime (Gemini's free tier allows only
 * a few requests per minute).
 */
const MAX_STEPS = 8

/** Longest part of the prompt quoted in the status feed. */
const MAX_QUOTED_PROMPT = 120

function quote(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim()
  return oneLine.length > MAX_QUOTED_PROMPT
    ? `${oneLine.slice(0, MAX_QUOTED_PROMPT - 1)}…`
    : oneLine
}

/**
 * "3 nodes added, 2 edges added", or "" when nothing changed. English, for
 * the logs and the status text fallback; clients render the tally values in
 * their own language.
 */
function describeTally(tally: DesignTally): string {
  const parts: [number, string, string][] = [
    [tally.nodesAdded, "node", "added"],
    [tally.nodesUpdated, "node", "updated"],
    [tally.nodesDeleted, "node", "deleted"],
    [tally.edgesAdded, "edge", "added"],
    [tally.edgesDeleted, "edge", "deleted"],
  ]
  return parts
    .filter(([count]) => count > 0)
    .map(([count, noun, verb]) => `${count} ${noun}${count === 1 ? "" : "s"} ${verb}`)
    .join(", ")
}

/** Where the agent's cursor starts: the middle of the existing components. */
function startingCursor(allNodes: readonly CanvasNode[]): Point {
  const { absolute } = readHierarchy(allNodes)
  const nodes = allNodes.filter(isComponentNode)
  if (nodes.length === 0) return { x: 0, y: 0 }
  const centers = nodes.map((node) =>
    centerOfBox({ ...node, position: absolute.get(node.id) ?? node.position }),
  )
  const xs = centers.map((center) => center.x)
  const ys = centers.map((center) => center.y)
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  }
}

/** A failure status safe to show every participant (no internals). */
function failureStatus(error: unknown): StatusUpdate {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    return {
      code: "rateLimited",
      text: "Ghost AI hit the AI model's rate limit. Try again in a minute.",
    }
  }
  if (
    cause instanceof Error &&
    /api key|LIVEBLOCKS_SECRET_KEY/i.test(cause.message)
  ) {
    return {
      code: "designNotConfigured",
      text: "Ghost AI is not configured correctly, so the design could not run.",
    }
  }
  return {
    code: "designFailed",
    text: "Ghost AI could not finish this design. Changes made so far stay on the canvas.",
  }
}

/**
 * Design generation. Gemini reads the prompt and the current canvas and edits
 * the canvas through tools (add, move, resize, update and delete nodes; add
 * and delete edges) that write to the room with Liveblocks' `mutateFlow`, so
 * every participant sees each change as it happens. While it runs, the agent
 * appears in the room as "Ghost AI" (thinking, with a cursor on what it is
 * editing) and posts progress to the room's AI status feed as message codes,
 * which each participant reads in their own language. The model writes labels
 * and its summary in the language of the person who started the run.
 */
export const designAgent = task({
  id: DESIGN_AGENT_TASK_ID,
  // A retry would replay the whole design on top of the partial result.
  retry: { maxAttempts: 1 },
  maxDuration: 300,
  run: async (
    payload: DesignAgentPayload,
    { ctx, signal },
  ): Promise<DesignAgentOutput> => {
    const { prompt, roomId, locale = "en" } = payload
    const presence = new AgentPresence(roomId)
    const status = new StatusFeed(roomId, ctx.run.id)
    const tally = createTally()

    logger.info("Design agent started", { roomId, prompt, locale })
    await status.prepare()
    const quoted = quote(prompt)
    await status.publish("started", {
      code: "designStarted",
      values: { prompt: quoted },
      text: `Ghost AI is working on “${quoted}”`,
    })

    try {
      const canvas = await readCanvas(roomId)
      await presence.start(startingCursor(canvas.nodes))
      await status.publish(
        "processing",
        canvas.nodes.length === 0
          ? { code: "designPlanning", text: "Planning a new design…" }
          : {
              code: "designReading",
              values: { nodes: canvas.nodes.length, edges: canvas.edges.length },
              text: `Reading the canvas (${canvas.nodes.length} nodes, ${canvas.edges.length} edges)…`,
            },
      )

      let lastReported = ""
      const result = await generateText({
        model: aiModel,
        instructions: designInstructions(locale),
        prompt: designPrompt(prompt, describeCanvas(canvas.nodes, canvas.edges)),
        tools: createCanvasTools({ roomId, presence, tally }),
        // One tool call at a time: each edit sees the previous one's result,
        // so layout never places two new nodes in the same free cell.
        toolCallConcurrency: 1,
        stopWhen: isStepCount(MAX_STEPS),
        abortSignal: signal,
        onStepEnd: async () => {
          const progress = describeTally(tally)
          if (progress && progress !== lastReported) {
            lastReported = progress
            await status.publish("processing", {
              code: "designUpdating",
              values: { ...tally },
              text: `Updating the canvas: ${progress}`,
            })
          }
        },
      })

      const changes = describeTally(tally)
      const summary = result.text.trim()
      await status.publish("complete", {
        code: "designDone",
        values: {
          ...tally,
          ...(summary
            ? { summary: summary.slice(0, MAX_STATUS_TEXT_LENGTH) }
            : {}),
        },
        text: changes
          ? `Done: ${changes}.${summary ? ` ${summary}` : ""}`
          : summary || "Done: no changes were needed.",
      })
      logger.info("Design agent finished", { roomId, ...tally })
      return { ...tally, summary }
    } catch (error) {
      logger.error("Design agent failed", {
        roomId,
        error: error instanceof Error ? error.message : String(error),
        ...tally,
      })
      await status.publish("error", failureStatus(error))
      throw error
    } finally {
      await presence.stop()
    }
  },
})
