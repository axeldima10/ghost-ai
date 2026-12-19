import { logger, metadata, task } from "@trigger.dev/sdk"

import { centerOfBox, type Point } from "@/lib/canvas-layout"
import type { AiEffort } from "@/lib/ai-providers"
import type { Locale } from "@/lib/i18n/config"
import { isComponentNode } from "@/lib/canvas-nodes"
import { readHierarchy } from "@/lib/canvas-zones"
import { hasDesignIssues, type DesignIssues } from "@/lib/design-review"
import type { CanvasNode } from "@/types/canvas"
import { MAX_STATUS_TEXT_LENGTH, type AiStatusCode } from "@/types/tasks"

import { runFailureOf, runFailureStatus } from "./ai/run-failure"
import { loadRunModel } from "./ai/run-model"
import { AgentPresence } from "./design/agent-presence"
import { readCanvas, type DesignTally } from "./design/canvas-tools"
import { runDesign } from "./design/run-design"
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
  /**
   * The starter's `AiConnection` (spec 45): the task loads it, checks it
   * belongs to `userId` and decrypts the key in memory. Payloads are stored
   * and shown in the Trigger.dev dashboard, so never the key itself.
   */
  connectionId: string
  /** Clerk user ID of the user who started the run. */
  userId: string
  /**
   * The model and effort chosen for this run (spec 45a), checked by the
   * route and again by the task. Absent in runs started before 45a.
   */
  modelId?: string
  effort?: AiEffort | null
}

/**
 * Run metadata the starting client reads when the run fails (spec 45): the
 * failure's status code, so the chat says why in the user's language.
 * A `type` alias: Trigger.dev metadata must be JSON-compatible.
 */
export type DesignRunMetadata = {
  failureCode?: AiStatusCode
}

/** What a finished run returns (visible to whoever follows the run). */
export interface DesignAgentOutput extends DesignTally {
  /** The model's own summary of what it changed. */
  summary: string
  /**
   * What the final review could not fix (spec 41); clients list it after
   * the summary, in their own language.
   */
  issues: DesignIssues
}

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
    [tally.edgesUpdated, "edge", "updated"],
    [tally.edgesDeleted, "edge", "deleted"],
    [tally.zonesAdded, "zone", "added"],
    [tally.notesAdded, "note", "added"],
  ]
  return parts
    .filter(([count]) => count > 0)
    .map(([count, noun, verb]) => `${count} ${noun}${count === 1 ? "" : "s"} ${verb}`)
    .join(", ")
}

/**
 * "1 connection without an action, 2 overlaps", or "" when the review left
 * nothing. English, for the logs and the status text fallback.
 */
function describeIssues(issues: DesignIssues): string {
  const parts: [number, string][] = [
    [issues.unlabeledEdges, "connection(s) without an action"],
    [issues.vagueLabels, "connection(s) with a vague label"],
    [issues.overlaps, "overlap(s)"],
    [issues.zoneConflicts, "zone conflict(s)"],
    [issues.overlappingLines, "pair(s) of connections drawn on top of each other"],
  ]
  return parts
    .filter(([count]) => count > 0)
    .map(([count, what]) => `${count} ${what}`)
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

const NOT_CONFIGURED: StatusUpdate = {
  code: "designNotConfigured",
  text: "Ghost AI is not configured correctly, so the design could not run.",
}

/** A failure status safe to show every participant (no internals, no provider text). */
function failureStatus(error: unknown, failure: ReturnType<typeof runFailureOf>): StatusUpdate {
  const status = runFailureStatus(failure, NOT_CONFIGURED)
  if (status) return status
  if (error instanceof Error && /LIVEBLOCKS_SECRET_KEY/.test(error.message)) {
    return NOT_CONFIGURED
  }
  return {
    code: "designFailed",
    text: "Ghost AI could not finish this design. Changes made so far stay on the canvas.",
  }
}

/**
 * Design generation. The starter's own model (spec 45) reads the prompt and the current canvas and edits
 * the canvas through tools (components, edges, zones and notes; see
 * `design/canvas-tools.ts`) that write to the room with Liveblocks' `mutateFlow`, so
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
    const { prompt, roomId, locale = "en", connectionId, userId, modelId, effort } = payload
    const presence = new AgentPresence(roomId)
    const status = new StatusFeed(roomId, ctx.run.id)
    /** The counts so far, for the failure log. */
    let progress: DesignTally | undefined
    logger.info("Design agent started", { roomId, prompt, locale, userId })
    await status.prepare()
    const quoted = quote(prompt)
    await status.publish("started", {
      code: "designStarted",
      values: { prompt: quoted },
      text: `Ghost AI is working on “${quoted}”`,
    })

    try {
      const { model, info } = await loadRunModel({ connectionId, userId, modelId, effort })
      logger.info("Design agent model", { ...info })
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
      const { tally, summary, steps, review } = await runDesign({
        prompt,
        roomId,
        locale,
        canvas,
        presence,
        signal,
        model,
        onStepEnd: async (tally) => {
          progress = tally
          const changes = describeTally(tally)
          if (changes && changes !== lastReported) {
            lastReported = changes
            await status.publish("processing", {
              code: "designUpdating",
              values: { ...tally },
              text: `Updating the canvas: ${changes}`,
            })
          }
        },
      })

      const changes = describeTally(tally)
      const issues = describeIssues(review.issues)
      const text = changes
        ? `Done: ${changes}.${summary ? ` ${summary}` : ""}`
        : summary || "Done: no changes were needed."
      await status.publish("complete", {
        code: "designDone",
        values: {
          ...tally,
          ...(summary
            ? { summary: summary.slice(0, MAX_STATUS_TEXT_LENGTH) }
            : {}),
          // Only the counts that are not zero (status values are capped).
          ...Object.fromEntries(
            Object.entries(review.issues).filter(([, count]) => count > 0),
          ),
        },
        text: hasDesignIssues(review.issues) ? `${text} To check: ${issues}.` : text,
      })
      logger.info("Design agent finished", {
        roomId,
        steps,
        ...tally,
        fixed: review.fixed,
        issues: review.details,
      })
      return { ...tally, summary, issues: review.issues }
    } catch (error) {
      const failure = runFailureOf(error)
      // Provider errors are logged by reason and HTTP status only: their
      // messages can quote part of the key.
      logger.error("Design agent failed", {
        roomId,
        reason: failure.reason,
        httpStatus: failure.httpStatus,
        ...(failure.reason === "other" ? { error: failure.error.message } : {}),
        ...progress,
      })
      const update = failureStatus(error, failure)
      const runMetadata: DesignRunMetadata = { failureCode: update.code }
      metadata.set("failureCode", runMetadata.failureCode ?? null)
      await status.publish("error", update)
      throw failure.error
    } finally {
      await presence.stop()
    }
  },
})
