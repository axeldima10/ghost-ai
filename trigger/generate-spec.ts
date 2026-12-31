import { logger, metadata, schemaTask } from "@trigger.dev/sdk"
import { generateText } from "ai"

import { lldCanvasOf } from "@/lib/lld/canvas"
import { describeDesignsForPack, undesignedComponentNames } from "@/lib/lld/pack"
import { generateSpecPayloadSchema } from "@/lib/spec-input"
import type { AiStatusCode, AiStatusKind } from "@/types/tasks"

import { runFailureOf, runFailureStatus } from "./ai/run-failure"
import { loadRunModel } from "./ai/run-model"
import { readPackDesigns } from "./build-pack/read-inputs"
import {
  describeCanvasForSpec,
  describeChatForSpec,
  specInstructions,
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
  /** The current phase as a message key (`ai.status.codes.*`), shown in the user's language. */
  code: AiStatusCode
  /** English description of the current phase; the fallback for `code`. */
  text: string
}

/** A phase: its message code and English text. */
type SpecStatus = Pick<SpecRunMetadata, "code" | "text">

/** The run's output: the stored spec's ID and its Markdown. */
export type GenerateSpecOutput = {
  /** `ProjectSpec` ID, for `GET /api/projects/[projectId]/specs/[specId]/download`. */
  specId: string
  markdown: string
}

function setStatus(status: AiStatusKind, { code, text }: SpecStatus): void {
  const value: SpecRunMetadata = { status, code, text }
  metadata
    .set("status", value.status)
    .set("code", value.code)
    .set("text", value.text)
}

const NOT_CONFIGURED: SpecStatus = {
  code: "specNotConfigured",
  text: "Ghost AI is not configured correctly, so the spec could not be generated.",
}

/** A failure status safe to show the user (no internals, no provider text). */
function failureStatus(failure: ReturnType<typeof runFailureOf>): SpecStatus {
  return (
    runFailureStatus(failure, NOT_CONFIGURED) ?? {
      code: "specFailed",
      text: "Ghost AI could not generate the spec.",
    }
  )
}

/** Removes a code fence the model may have wrapped the whole document in. */
function unwrapMarkdown(text: string): string {
  const trimmed = text.trim()
  const fenced = /^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/i.exec(trimmed)
  return (fenced ? fenced[1] : trimmed).trim()
}

/**
 * Spec generation. The starter's own model (spec 45) reads the canvas (nodes and edges) and the room's
 * AI chat and writes a Markdown technical spec in the requester's language
 * (`locale`; headings from `SPEC_SECTIONS`), which is stored (Vercel Blob +
 * `ProjectSpec` record) and returned with its ID as the run's output.
 * Progress is reported in the run's metadata (`status`, `code`, `text`). A failed
 * attempt is retried (trigger.config.ts defaults): the spec is saved last, as
 * one new record, so a retry never leaves a duplicate. Failures retrying
 * cannot fix (no connection, key refused, no credits, model gone) end the
 * run at once.
 */
export const generateSpec = schemaTask({
  id: GENERATE_SPEC_TASK_ID,
  schema: generateSpecPayloadSchema,
  maxDuration: 300,
  run: async (payload, { signal }): Promise<GenerateSpecOutput> => {
    const {
      projectId,
      roomId,
      chatHistory,
      nodes,
      edges,
      locale,
      connectionId,
      userId,
      modelId,
      effort,
    } = payload
    logger.info("Spec generation started", {
      projectId,
      roomId,
      nodes: nodes.length,
      edges: edges.length,
      chatMessages: chatHistory.length,
      locale,
      userId,
    })
    setStatus("started", {
      code: "specStarted",
      text: "Ghost AI is reading the canvas and chat…",
    })

    // Which step failed, for the log and the user's message.
    let step: "generate" | "save" = "generate"
    try {
      const { model, info } = await loadRunModel({ connectionId, userId, modelId, effort })
      logger.info("Spec generation model", { ...info })
      // Low-level designs (spec 53, decision L6): the data model and APIs follow them.
      const designs = await readPackDesigns(projectId, nodes, edges)
      logger.info("Spec designs", { designs: designs?.items.length ?? 0 })
      const prompt = specPrompt(
        describeCanvasForSpec(nodes, edges),
        describeChatForSpec(chatHistory),
        designs
          ? describeDesignsForPack(designs, null, undesignedComponentNames(lldCanvasOf(nodes, edges), designs))
          : null,
      )
      setStatus("processing", {
        code: "specWriting",
        text: "Writing the technical spec…",
      })

      const result = await generateText({
        model,
        instructions: specInstructions(locale),
        prompt,
        abortSignal: signal,
      })

      const markdown = unwrapMarkdown(result.text)
      if (!markdown) throw new Error("The model returned an empty spec")

      setStatus("processing", {
        code: "specSaving",
        text: "Saving the technical spec…",
      })
      step = "save"
      const specId = await saveProjectSpec(projectId, markdown)

      setStatus("complete", {
        code: "specReady",
        text: "The technical spec is ready.",
      })
      logger.info("Spec generation finished", {
        projectId,
        roomId,
        specId,
        characters: markdown.length,
      })
      return { specId, markdown }
    } catch (error) {
      const failure = runFailureOf(error)
      // Provider errors are logged by reason and HTTP status only: their
      // messages can quote part of the key.
      logger.error("Spec generation failed", {
        projectId,
        roomId,
        step,
        reason: failure.reason,
        httpStatus: failure.httpStatus,
        ...(failure.reason === "other" ? { error: failure.error.message } : {}),
      })
      setStatus(
        "error",
        step === "save"
          ? {
              code: "specSaveFailed",
              text: "Ghost AI wrote the spec but could not save it. Try again.",
            }
          : failureStatus(failure),
      )
      throw failure.error
    }
  },
})
