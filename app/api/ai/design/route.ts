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
import { parseDesignRequestInput } from "@/lib/design-input"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { createRunReadToken } from "@/lib/run-tokens"
import { createTaskRun } from "@/lib/task-runs"
import type { designAgent } from "@/trigger/design-agent"

/**
 * Starts a design generation run. Body: `{ prompt, roomId }` (`projectId`
 * optional, must equal `roomId`; `locale` optional, the language the AI
 * writes labels and its summary in; `modelId` and `effort` optional, see
 * below). Owner or collaborator only (else 404). The run uses the caller's
 * own AI connection (spec 45): `409 { error: "ai_not_connected" }` without
 * one. The model and effort (spec 45a) must be allowed for that connection,
 * else `400 { error: "invalid_model" }`; missing values fall back to its
 * defaults, and the choice used becomes the new defaults. The payload
 * carries the connection and user IDs and the model and effort, never the
 * key. Records the run for the user and answers
 * `202 { runId, publicToken }`; the token reads this one run only, for
 * `useRealtimeRun` in the AI sidebar.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseDesignRequestInput(request)
  if (!input.ok) return badRequest(input.error)

  const { prompt, roomId, projectId, locale, choice: requested } = input.value
  if (!(await getProjectAccess(projectId, identity))) return notFound()
  const connection = await resolveRunConnection(identity.userId, requested)
  if (!connection.ok) {
    return connection.error === AI_NOT_CONNECTED
      ? conflict(AI_NOT_CONNECTED)
      : badRequest(connection.error)
  }
  const { connectionId, choice } = connection

  let runId: string
  try {
    const handle = await tasks.trigger<typeof designAgent>("design-agent", {
      prompt,
      roomId,
      locale,
      connectionId,
      userId: identity.userId,
      modelId: choice.modelId,
      effort: choice.effort,
    })
    runId = handle.id
  } catch (error) {
    console.error("Triggering the design task failed", error)
    return jsonError(502, "Could not start the design generation")
  }

  await rememberRunChoice(connectionId, choice)

  // The run is already going, so the request must not fail from here on:
  // the client would report a failure while the agent edits the canvas.
  // Without the record only token renewal (`/api/ai/design/token`) is lost.
  try {
    await createTaskRun(runId, projectId, identity.userId)
  } catch (error) {
    console.error("Recording the design run failed", { runId, error })
  }

  let publicToken: string
  try {
    publicToken = await createRunReadToken(runId)
  } catch (error) {
    // The run is already going; its progress still shows in the room's
    // status feed and its edits on the canvas.
    console.error("Creating the run token failed", error)
    return jsonError(502, "The design started, but its progress cannot be followed")
  }

  return Response.json({ runId, publicToken }, { status: 202 })
}
