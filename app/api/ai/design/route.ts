import { tasks } from "@trigger.dev/sdk"

import {
  badRequest,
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
 * writes labels and its summary in). Owner or collaborator only (else 404).
 * Records the run for the user and answers `202 { runId, publicToken }`; the
 * token reads this one run only, for `useRealtimeRun` in the AI sidebar.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseDesignRequestInput(request)
  if (!input.ok) return badRequest(input.error)

  const { prompt, roomId, projectId, locale } = input.value
  if (!(await getProjectAccess(projectId, identity))) return notFound()

  let runId: string
  try {
    const handle = await tasks.trigger<typeof designAgent>("design-agent", {
      prompt,
      roomId,
      locale,
    })
    runId = handle.id
  } catch (error) {
    console.error("Triggering the design task failed", error)
    return jsonError(502, "Could not start the design generation")
  }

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
