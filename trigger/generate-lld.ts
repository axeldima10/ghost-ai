import { AbortTaskRunError, logger, metadata, schemaTask } from "@trigger.dev/sdk"

import { parseStoredBuildPackAnswers } from "@/lib/build-pack-input"
import { generateLldPayloadSchema } from "@/lib/lld/input"
import {
  readLatestDesigns,
  readLatestFlowSet,
  saveDesignRecord,
  saveFlowSetRecord,
  type Warn,
} from "@/lib/lld/records"
import type { AiStatusCode, AiStatusKind, AiStatusValues } from "@/types/tasks"

import { runFailureOf, runFailureStatus } from "./ai/run-failure"
import { loadRunModel } from "./ai/run-model"
import { readLatestSpec, readProjectName, readRoomChat } from "./build-pack/read-inputs"
import { readCanvas } from "./design/canvas-tools"
import { StatusFeed } from "./design/status-feed"
import { LldNothingDesignedError, writeDesigns } from "./lld/write-designs"
import { getTaskPrisma } from "./spec/prisma"
import { describeCanvasForSpec, describeChatForSpec } from "./spec/instructions"

export const GENERATE_LLD_TASK_ID = "generate-lld"

/** Run metadata for realtime tracking, like build pack runs. JSON-compatible. */
export type LldRunMetadata = {
  status: AiStatusKind
  code: AiStatusCode
  values: AiStatusValues
  text: string
}

type LldStatus = Pick<LldRunMetadata, "code" | "text"> & { values?: AiStatusValues }

/** The run's output. */
export type GenerateLldOutput = {
  /** Components designed and saved. */
  designed: string[]
  /** Components whose design failed (the run went on). */
  failed: string[]
  /** Flows saved; null when the flows could not be written. */
  flowCount: number | null
}

function setStatus(status: AiStatusKind, { code, text, values = {} }: LldStatus): void {
  const value: LldRunMetadata = { status, code, values, text }
  metadata.set("status", value.status).set("code", value.code).set("values", value.values).set("text", value.text)
}

const FAILED: LldStatus = { code: "lldFailed", text: "Ghost AI could not write the designs." }

const warn: Warn = (message, details) => logger.warn(message, details)

/**
 * Low-level design generation (spec 53). Reads the live canvas, the room's
 * chat, the latest technical spec, the latest build pack's stack and the
 * project's existing designs, then writes the designs of the chosen
 * components on the starter's own model (spec 45): shared contracts first
 * (several components, or none designed yet), one call per component in
 * reference order (each saved as soon as it passes, and announced in the
 * room's status feed so every client refreshes its list), then the flows.
 * One attempt: a retry would spend the user's credits again; each model call
 * already retries transient provider errors. A run stopped by an error keeps
 * the designs already saved.
 */
export const generateLld = schemaTask({
  id: GENERATE_LLD_TASK_ID,
  schema: generateLldPayloadSchema,
  // About one call per component plus two; at most 30 components per run.
  maxDuration: 1800,
  retry: { maxAttempts: 1 },
  run: async (payload, { signal, ctx }): Promise<GenerateLldOutput> => {
    const { projectId, roomId, nodeIds, instruction, locale, connectionId, userId, modelId, effort } = payload
    logger.info("Low-level design started", { projectId, roomId, components: nodeIds.length, locale, userId, hasInstruction: Boolean(instruction) })
    setStatus("started", { code: "lldContracts", text: "Settling the shared names…" })
    const feed = new StatusFeed(roomId, ctx.run.id, "lld")

    try {
      const { model, info } = await loadRunModel({ connectionId, userId, modelId, effort })
      logger.info("Low-level design model", { ...info })

      const prisma = getTaskPrisma()
      const [projectName, canvas, chat, latestSpec, existing, existingFlows, pack] = await Promise.all([
        readProjectName(projectId),
        readCanvas(roomId),
        readRoomChat(roomId),
        readLatestSpec(projectId),
        readLatestDesigns(prisma, projectId),
        readLatestFlowSet(prisma, projectId),
        prisma.buildPack.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" }, select: { answers: true } }),
      ])
      if (!projectName) throw new AbortTaskRunError("The project no longer exists")
      const stack = pack ? (parseStoredBuildPackAnswers(pack.answers)?.stack ?? null) : null
      logger.info("Low-level design inputs", {
        nodes: canvas.nodes.length,
        edges: canvas.edges.length,
        chatMessages: chat.length,
        hasSpec: latestSpec !== null,
        existingDesigns: existing.length,
        existingFlows: existingFlows?.flows.length ?? 0,
      })
      await feed.prepare()

      const result = await writeDesigns({
        model,
        locale,
        signal,
        nodes: canvas.nodes,
        edges: canvas.edges,
        nodeIds,
        instruction,
        existing: existing.map((item) => item.doc),
        existingFlows,
        sources: {
          projectName,
          canvas: describeCanvasForSpec(canvas.nodes, canvas.edges),
          chat: describeChatForSpec(chat),
          latestSpec,
          stack,
        },
        saveDesign: async (design) => {
          const designId = await saveDesignRecord(prisma, { projectId, userId, ...design }, warn)
          logger.info("Design saved", { projectId, nodeId: design.doc.nodeId, designId, inconsistencies: design.doc.inconsistencies.length })
          await feed.publish("complete", {
            code: "lldSaved",
            values: { name: design.doc.name },
            text: `Ghost AI designed ${design.doc.name}.`,
          })
        },
        saveFlows: (flows, removedKeys) => saveFlowSetRecord(prisma, { projectId, flows, removedKeys }, warn),
        onProgress: (progress) => {
          if (progress.phase === "contracts") {
            setStatus("processing", { code: "lldContracts", text: "Settling the shared names…" })
          } else if (progress.phase === "writing") {
            if (progress.done >= progress.total) return
            setStatus("processing", {
              code: "lldWriting",
              values: { done: progress.done, total: progress.total, name: progress.name },
              text: `Designing ${progress.name}, ${progress.done + 1} of ${progress.total}…`,
            })
          } else {
            setStatus("processing", { code: "lldFlows", text: "Writing the flows…" })
          }
        },
      })

      setStatus("complete", {
        code: "lldReady",
        values: { designed: result.designed.length, failed: result.failed.length },
        text: "The designs are ready.",
      })
      logger.info("Low-level design finished", {
        projectId,
        designed: result.designed.length,
        failed: result.failed.length,
        usedContracts: result.usedContracts,
        flows: result.flowCount,
        inconsistencies: result.inconsistencies,
      })
      return { designed: result.designed, failed: result.failed, flowCount: result.flowCount }
    } catch (error) {
      const failure = runFailureOf(error)
      // Provider errors are logged by reason and HTTP status only: their messages can quote part of the key.
      logger.error("Low-level design failed", {
        projectId,
        roomId,
        reason: failure.reason,
        httpStatus: failure.httpStatus,
        ...(failure.reason === "other" ? { error: failure.error.message } : {}),
        ...(error instanceof LldNothingDesignedError ? { failedComponents: error.failed.length } : {}),
      })
      setStatus("error", runFailureStatus(failure, FAILED) ?? FAILED)
      throw failure.error
    }
  },
})
