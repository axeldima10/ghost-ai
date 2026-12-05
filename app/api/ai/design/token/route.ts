import {
  badRequest,
  jsonError,
  notFound,
  unauthorized,
} from "@/lib/api-response"
import { parseDesignTokenInput } from "@/lib/design-input"
import { getCurrentIdentity } from "@/lib/project-access"
import { createRunReadToken } from "@/lib/run-tokens"
import { isTaskRunOwner } from "@/lib/task-runs"

/**
 * Issues a Trigger.dev public token that can read one run only. Body:
 * `{ runId }`. Only the user who started the run (per its `TaskRun` record)
 * gets a token; anyone else gets 404. Answers `{ token }`. Use it to renew a
 * token; `POST /api/ai/design` already returns one with the run.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseDesignTokenInput(request)
  if (!input.ok) return badRequest(input.error)

  const { runId } = input.value
  if (!(await isTaskRunOwner(runId, identity.userId))) return notFound()

  try {
    const token = await createRunReadToken(runId)
    return Response.json({ token })
  } catch (error) {
    console.error("Creating the run token failed", error)
    return jsonError(502, "Could not create a token for this run")
  }
}
