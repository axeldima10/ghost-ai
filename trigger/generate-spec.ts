import { logger, metadata, schemaTask } from "@trigger.dev/sdk"
import { APICallError, generateText, RetryError } from "ai"

import { aiModel } from "@/lib/ai-model"
import { generateSpecPayloadSchema } from "@/lib/spec-input"
import type { AiStatusKind } from "@/types/tasks"

import {
  describeCanvasForSpec,
  describeChatForSpec,
  SPEC_INSTRUCTIONS,
  specPrompt,
} from "./spec/instructions"
import { saveProjectSpec } from "./spec/save-spec"

export const GENERATE_SPEC_TASK_ID = "generate-spec"

/**
 * Run metadata for realtime tracking (`useRealtimeRun` → `run.metadata`).
 * A `type` alias: Trigger.dev metadata must be JSON-compatible.
 */
export type SpecRunMetadata = {
  /** Same phases as the room's AI status feed. */
  status: AiStatusKind
  /** Short, user-facing description of the current phase. */
  text: string
}

/** The run's output: the stored spec's ID and its Markdown. */
export type GenerateSpecOutput = {
  /** `ProjectSpec` ID, for `GET /api/projects/[projectId]/specs/[specId]/download`. */
  specId: string
  markdown: string
}

function setStatus(status: AiStatusKind, text: string): void {
  const value: SpecRunMetadata = { status, text }
  metadata.set("status", value.status).set("text", value.text)
}

/** A failure message safe to show the user (no internals). */
function failureMessage(error: unknown): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    return "Ghost AI hit the AI model's rate limit. Try again in a minute."
  }
  if (cause instanceof Error && /api key/i.test(cause.message)) {
    return "Ghost AI is not configured correctly, so the spec could not be generated."
  }
  return "Ghost AI could not generate the spec."
}

/** Removes a code fence the model may have wrapped the whole document in. */
function unwrapMarkdown(text: string): string {
  const trimmed = text.trim()
  const fenced = /^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/i.exec(trimmed)
  return (fenced ? fenced[1] : trimmed).trim()
}

/**
 * Spec generation. Gemini reads the canvas (nodes and edges) and the room's
 * AI chat and writes a Markdown technical spec, which is stored (Vercel Blob +
 * `ProjectSpec` record) and returned with its ID as the run's output.
 * Progress is reported in the run's metadata (`status`, `text`). A failed
 * attempt is retried (trigger.config.ts defaults): the spec is saved last, as
 * one new record, so a retry never leaves a duplicate.
 */
export const generateSpec = schemaTask({
  id: GENERATE_SPEC_TASK_ID,
  schema: generateSpecPayloadSchema,
  maxDuration: 300,
  run: async (payload, { signal }): Promise<GenerateSpecOutput> => {
    const { projectId, roomId, chatHistory, nodes, edges } = payload
    logger.info("Spec generation started", {
      projectId,
      roomId,
      nodes: nodes.length,
      edges: edges.length,
      chatMessages: chatHistory.length,
    })
    setStatus("started", "Ghost AI is reading the canvas and chat…")

    // Which step failed, for the log and the user's message.
    let step: "generate" | "save" = "generate"
    try {
      const prompt = specPrompt(
        describeCanvasForSpec(nodes, edges),
        describeChatForSpec(chatHistory),
      )
      setStatus("processing", "Writing the technical spec…")

      const result = await generateText({
        model: aiModel,
        instructions: SPEC_INSTRUCTIONS,
        prompt,
        abortSignal: signal,
      })

      const markdown = unwrapMarkdown(result.text)
      if (!markdown) throw new Error("The model returned an empty spec")

      setStatus("processing", "Saving the technical spec…")
      step = "save"
      const specId = await saveProjectSpec(projectId, markdown)

      setStatus("complete", "The technical spec is ready.")
      logger.info("Spec generation finished", {
        projectId,
        roomId,
        specId,
        characters: markdown.length,
      })
      return { specId, markdown }
    } catch (error) {
      logger.error("Spec generation failed", {
        projectId,
        roomId,
        step,
        error: error instanceof Error ? error.message : String(error),
      })
      setStatus(
        "error",
        step === "save"
          ? "Ghost AI wrote the spec but could not save it. Try again."
          : failureMessage(error),
      )
      throw error
    }
  },
})
