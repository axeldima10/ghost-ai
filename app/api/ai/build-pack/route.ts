import { tasks } from "@trigger.dev/sdk"

import { rememberRunChoice, resolveRunConnection } from "@/lib/ai-connections"
import { AI_NOT_CONNECTED } from "@/lib/ai-providers"
import { badRequest, conflict, jsonError, notFound, unauthorized } from "@/lib/api-response"
import { parseBuildPackRequestInput } from "@/lib/build-pack-input"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { createTaskRun } from "@/lib/task-runs"
import type { generateBuildPack } from "@/trigger/generate-build-pack"

/**
 * Starts a build pack run (spec 46). Body: `{ roomId, answers, locale,
 * modelId?, effort? }`. The project is resolved from `roomId` for the
 * signed-in user (owner or collaborator, else 404). The run uses the
 * caller's own AI connection: `409 { error: "ai_not_connected" }` without
 * one, `400 { error: "invalid_model" }` for a model or effort it does not
 * allow; the choice used becomes the defaults. The task reads the canvas,
 * the chat and the latest spec itself; the payload carries the connection
 * and user IDs, never the key. Answers `202 { runId }`;
 * `POST /api/ai/build-pack/token` then gives that user a token to follow it.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseBuildPackRequestInput(request)
  if (!input.ok) return badRequest(input.error)

  const { roomId, answers, locale, modelId, effort } = input.value
  const access = await getProjectAccess(roomId, identity)
  if (!access) return notFound()
  const projectId = access.project.id
  const connection = await resolveRunConnection(identity.userId, { modelId, effort })
  if (!connection.ok) {
    return connection.error === AI_NOT_CONNECTED
      ? conflict(AI_NOT_CONNECTED)
      : badRequest(connection.error)
  }
  const { connectionId, choice } = connection

  let runId: string
  try {
    const handle = await tasks.trigger<typeof generateBuildPack>("generate-build-pack", {
      projectId,
      roomId,
      answers,
      locale,
      connectionId,
      userId: identity.userId,
      modelId: choice.modelId,
      effort: choice.effort,
    })
    runId = handle.id
  } catch (error) {
    console.error("Triggering the build pack task failed", error)
    return jsonError(502, "Could not start the build pack generation")
  }

  await rememberRunChoice(connectionId, choice)

  // Without the record no one can get a token for the run (see the spec route).
  try {
    await createTaskRun(runId, projectId, identity.userId)
  } catch (error) {
    console.error("Recording the build pack run failed", { runId, error })
    return jsonError(502, "Could not start the build pack generation")
  }

  return Response.json({ runId }, { status: 202 })
}
