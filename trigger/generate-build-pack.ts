import { AbortTaskRunError, logger, metadata, schemaTask } from "@trigger.dev/sdk"

import { generateBuildPackPayloadSchema } from "@/lib/build-pack-input"
import { isComponentNode } from "@/lib/canvas-nodes"
import { lldCanvasOf } from "@/lib/lld/canvas"
import { describeDesignsForPack, undesignedComponentNames } from "@/lib/lld/pack"
import type { AiStatusCode, AiStatusKind, AiStatusValues } from "@/types/tasks"

import { runFailureOf, runFailureStatus } from "./ai/run-failure"
import { loadRunModel } from "./ai/run-model"
import { describeComponentIds } from "./build-pack/instructions"
import { readLatestSpec, readPackDesigns, readProjectName, readRoomChat } from "./build-pack/read-inputs"
import { saveBuildPack } from "./build-pack/save-build-pack"
import { writeBuildPack } from "./build-pack/write-pack"
import { readCanvas } from "./design/canvas-tools"
import { describeCanvasForSpec, describeChatForSpec } from "./spec/instructions"

export const GENERATE_BUILD_PACK_TASK_ID = "generate-build-pack"

/**
 * Run metadata for realtime tracking, like spec runs. A `type` alias:
 * Trigger.dev metadata must be JSON-compatible.
 */
export type BuildPackRunMetadata = {
  status: AiStatusKind
  /** The current phase as a message key (`ai.status.codes.*`), worded by the client. */
  code: AiStatusCode
  /** `{ done, total }` while writing; empty otherwise. */
  values: AiStatusValues
  /** English description of the phase; the fallback for `code`. */
  text: string
}

type BuildPackStatus = Pick<BuildPackRunMetadata, "code" | "text"> & { values?: AiStatusValues }

/** The run's output: the stored pack's ID and how many files it holds. */
export type GenerateBuildPackOutput = {
  packId: string
  fileCount: number
}

function setStatus(status: AiStatusKind, { code, text, values = {} }: BuildPackStatus): void {
  const value: BuildPackRunMetadata = { status, code, values, text }
  metadata
    .set("status", value.status)
    .set("code", value.code)
    .set("values", value.values)
    .set("text", value.text)
}

const FAILED: BuildPackStatus = {
  code: "buildPackFailed",
  text: "Ghost AI could not write the build pack.",
}

/** The canvas has no component to build. */
class EmptyCanvasError extends Error {
  constructor() {
    super("The canvas has no components")
    this.name = "EmptyCanvasError"
  }
}

/**
 * Build pack generation (spec 46). Reads the canvas (live room), the room's
 * AI chat, the project's latest technical spec and the questionnaire, then
 * writes the pack on the starter's own model (spec 45): one structured plan
 * call (4–20 features in build order, checked with code), one call per
 * file, the progress tracker written with code. The files are zipped and
 * saved last, as one record, so a failed run saves nothing. One attempt
 * only: a retry would spend the user's credits on 10–25 calls again (each
 * call already retries transient provider errors itself).
 */
export const generateBuildPack = schemaTask({
  id: GENERATE_BUILD_PACK_TASK_ID,
  schema: generateBuildPackPayloadSchema,
  maxDuration: 600,
  retry: { maxAttempts: 1 },
  run: async (payload, { signal }): Promise<GenerateBuildPackOutput> => {
    const { projectId, roomId, answers, locale, connectionId, userId, modelId, effort } = payload
    logger.info("Build pack generation started", { projectId, roomId, layout: answers.layout, locale, userId })
    setStatus("started", { code: "buildPackPlanning", text: "Planning the features…" })

    let step: "generate" | "save" = "generate"
    try {
      const { model, info } = await loadRunModel({ connectionId, userId, modelId, effort })
      logger.info("Build pack model", { ...info })

      const [projectName, canvas, chat, latestSpec] = await Promise.all([
        readProjectName(projectId),
        readCanvas(roomId),
        readRoomChat(roomId),
        readLatestSpec(projectId),
      ])
      if (!projectName) throw new AbortTaskRunError("The project no longer exists")
      if (!canvas.nodes.some(isComponentNode)) throw new EmptyCanvasError()
      // Low-level designs (spec 53): their files and contracts go in the pack.
      const designs = await readPackDesigns(projectId, canvas.nodes, canvas.edges)
      logger.info("Build pack inputs", {
        designs: designs?.items.length ?? 0,
        nodes: canvas.nodes.length,
        edges: canvas.edges.length,
        chatMessages: chat.length,
        hasSpec: latestSpec !== null,
      })

      const pack = await writeBuildPack({
        model,
        nodes: canvas.nodes,
        locale,
        signal,
        designs,
        sources: {
          projectName,
          answers,
          canvas: describeCanvasForSpec(canvas.nodes, canvas.edges),
          components: describeComponentIds(canvas.nodes),
          chat: describeChatForSpec(chat),
          latestSpec,
          designs: designs
            ? describeDesignsForPack(
                designs,
                answers.layout,
                undesignedComponentNames(lldCanvasOf(canvas.nodes, canvas.edges), designs),
              )
            : null,
        },
        onProgress: (progress) => {
          if (progress.phase === "planning") {
            setStatus("processing", { code: "buildPackPlanning", text: "Planning the features…" })
          } else {
            const current = Math.min(progress.done + 1, progress.total)
            setStatus("processing", {
              code: "buildPackWriting",
              values: { done: progress.done, total: progress.total },
              text: `Writing ${current} of ${progress.total}…`,
            })
          }
        },
      })

      setStatus("processing", { code: "buildPackSaving", text: "Saving the build pack…" })
      step = "save"
      const packId = await saveBuildPack(projectId, answers, pack.files)

      setStatus("complete", { code: "buildPackReady", text: "The build pack is ready." })
      logger.info("Build pack generation finished", {
        projectId,
        packId,
        files: pack.files.length,
        features: pack.plan.features.length,
        uncovered: pack.uncovered.length,
        toDefine: pack.toDefineCount,
      })
      return { packId, fileCount: pack.files.length }
    } catch (error) {
      const failure = runFailureOf(error)
      // Provider errors are logged by reason and HTTP status only: their
      // messages can quote part of the key.
      logger.error("Build pack generation failed", {
        projectId,
        roomId,
        step,
        reason: failure.reason,
        httpStatus: failure.httpStatus,
        ...(failure.reason === "other" ? { error: failure.error.message } : {}),
      })
      setStatus("error", runFailureStatus(failure, FAILED) ?? FAILED)
      throw failure.error
    }
  },
})

