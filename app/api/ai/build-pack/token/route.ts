import { badRequest, jsonError, notFound, unauthorized } from "@/lib/api-response"
import { parseBuildPackTokenInput } from "@/lib/build-pack-input"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { createRunReadToken } from "@/lib/run-tokens"
import { findOwnedTaskRunProjectId } from "@/lib/task-runs"

/**
 * Issues a Trigger.dev public token that can read one build pack run only,
 * valid for 1 hour, like the spec token route. Body: `{ runId }`. Only the
 * user who started the run and who can still open its project gets a
 * token; anyone else gets 404. Answers `{ token }`.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseBuildPackTokenInput(request)
  if (!input.ok) return badRequest(input.error)

  const { runId } = input.value
  const projectId = await findOwnedTaskRunProjectId(runId, identity.userId)
  if (!projectId) return notFound()
  if (!(await getProjectAccess(projectId, identity))) return notFound()

  try {
    const token = await createRunReadToken(runId)
    return Response.json({ token })
  } catch (error) {
    console.error("Creating the build pack run token failed", error)
    return jsonError(502, "Could not create a token for this run")
  }
}
