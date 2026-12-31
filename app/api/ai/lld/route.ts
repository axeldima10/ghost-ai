import { tasks } from "@trigger.dev/sdk"

import { rememberRunChoice, resolveRunConnection } from "@/lib/ai-connections"
import { AI_NOT_CONNECTED } from "@/lib/ai-providers"
import { badRequest, conflict, jsonError, notFound, unauthorized } from "@/lib/api-response"
import { parseLldRequestInput } from "@/lib/lld/input"
import { latestDesignRecords } from "@/lib/lld/records"
import { selectComponentsToDesign } from "@/lib/lld/selection"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { readRoomCanvas } from "@/lib/project-designs"
import { createTaskRun } from "@/lib/task-runs"
import type { generateLld } from "@/trigger/generate-lld"

/**
 * Starts a low-level design run (spec 53). Body: `{ roomId, nodeIds?, mode,
 * instruction?, locale, modelId?, effort? }`. The project comes from
 * `roomId` for the signed-in user (owner or collaborator, else 404). The
 * components are chosen here from the live canvas and the project's latest
 * designs: `mode` `missing` (no design yet), `outdated` (missing or out of
 * date) or `all`, limited to `nodeIds` when given. `400 nothing_to_design`
 * when none is left, `400 too_many_components` over 30. The run uses the
 * caller's own AI connection (409 `ai_not_connected`, 400 `invalid_model`);
 * the payload never carries the key. Answers `202 { runId, total, nodeIds }`
 * (`nodeIds`, my addition, so the clients can show which ones are being designed).
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseLldRequestInput(request)
  if (!input.ok) return badRequest(input.error)

  const { roomId, nodeIds, mode, instruction, locale, modelId, effort } = input.value
  const access = await getProjectAccess(roomId, identity)
  if (!access) return notFound()
  const projectId = access.project.id
  const connection = await resolveRunConnection(identity.userId, { modelId, effort })
  if (!connection.ok) {
    return connection.error === AI_NOT_CONNECTED ? conflict(AI_NOT_CONNECTED) : badRequest(connection.error)
  }
  const { connectionId, choice } = connection

  let selection: ReturnType<typeof selectComponentsToDesign>
  try {
    const [canvas, latest] = await Promise.all([readRoomCanvas(roomId), latestDesignRecords(prisma, projectId)])
    selection = selectComponentsToDesign(canvas.nodes, canvas.edges, latest, mode, nodeIds)
  } catch (error) {
    console.error("Reading the canvas for a design run failed", { projectId, error })
    return jsonError(502, "Could not read the canvas")
  }
  if (!selection.ok) return badRequest(selection.error)

  let runId: string
  try {
    const handle = await tasks.trigger<typeof generateLld>("generate-lld", {
      projectId,
      roomId,
      nodeIds: selection.nodeIds,
      ...(instruction ? { instruction } : {}),
      locale,
      connectionId,
      userId: identity.userId,
      modelId: choice.modelId,
      effort: choice.effort,
    })
    runId = handle.id
  } catch (error) {
    console.error("Triggering the low-level design task failed", error)
    return jsonError(502, "Could not start the design run")
  }

  await rememberRunChoice(connectionId, choice)

  // Without the record no one can get a token for the run (see the spec route).
  try {
    await createTaskRun(runId, projectId, identity.userId)
  } catch (error) {
    console.error("Recording the design run failed", { runId, error })
    return jsonError(502, "Could not start the design run")
  }

  return Response.json({ runId, total: selection.nodeIds.length, nodeIds: selection.nodeIds }, { status: 202 })
}
