import { jsonError, notFound, unauthorized } from "@/lib/api-response"
import { readLatestFlowSet } from "@/lib/lld/records"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"

/**
 * The project's latest flows (spec 53), validated again on the way out;
 * `{ version, flows: [] }` when none were written yet. Owner or collaborator.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs/flows">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  try {
    const set = await readLatestFlowSet(prisma, access.project.id)
    return Response.json(set ?? { version: 1, flows: [] }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("Reading the flows from Blob failed", { projectId, error })
    return jsonError(502, "Could not load the flows")
  }
}
