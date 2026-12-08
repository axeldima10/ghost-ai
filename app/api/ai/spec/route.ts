import { tasks } from "@trigger.dev/sdk"

import { rememberRunChoice, resolveRunConnection } from "@/lib/ai-connections"
import { AI_NOT_CONNECTED } from "@/lib/ai-providers"
import {
  badRequest,
  conflict,
  jsonError,
  notFound,
  unauthorized,
} from "@/lib/api-response"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { parseSpecRequestInput } from "@/lib/spec-input"
import { createTaskRun } from "@/lib/task-runs"
import type { generateSpec } from "@/trigger/generate-spec"

/**
 * Starts a spec generation run. Body: `{ roomId, chatHistory, nodes, edges }`
 * plus an optional `locale` (the spec's language, English by default) and
 * optional `modelId` and `effort` (spec 45a: checked against the caller's
 * connection, `400 { error: "invalid_model" }` when not allowed, the
 * connection's defaults when missing; the choice used becomes the defaults).
 * The project is resolved from `roomId` for the signed-in user (owner or
 * collaborator, else 404); a client-sent `projectId` is ignored. The run
 * uses the caller's own AI connection (spec 45): `409 { error:
 * "ai_not_connected" }` without one; the payload carries the connection
 * and user IDs, never the key. Records the
 * run for the user and answers `202 { runId }`; `POST /api/ai/spec/token`
 * then gives that user a token to follow it.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseSpecRequestInput(request)
  if (!input.ok) return badRequest(input.error)

  const { roomId, chatHistory, nodes, edges, locale, modelId, effort } = input.value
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
    const handle = await tasks.trigger<typeof generateSpec>("generate-spec", {
      projectId,
      roomId,
      chatHistory,
      nodes,
      edges,
      locale,
      connectionId,
      userId: identity.userId,
      modelId: choice.modelId,
      effort: choice.effort,
    })
    runId = handle.id
  } catch (error) {
    console.error("Triggering the spec task failed", error)
    return jsonError(502, "Could not start the spec generation")
  }

  await rememberRunChoice(connectionId, choice)

  // Without the record no one can get a token for the run, so its result
  // could never be read: report the failure (the run only reads its input,
  // so letting it finish unread changes nothing).
  try {
    await createTaskRun(runId, projectId, identity.userId)
  } catch (error) {
    console.error("Recording the spec run failed", { runId, error })
    return jsonError(502, "Could not start the spec generation")
  }

  return Response.json({ runId }, { status: 202 })
}
