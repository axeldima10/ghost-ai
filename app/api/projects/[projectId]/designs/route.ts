import { notFound, unauthorized } from "@/lib/api-response"
import { latestDesignRecords, latestFlowSetRecord } from "@/lib/lld/records"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import type { DesignList } from "@/types/designs"

/**
 * The project's low-level designs (spec 53): the latest design of each
 * component (`{ nodeId, designId, designType, basis, basisHash, createdAt }`,
 * the basis so the client can say what changed) and the latest flow set.
 * Owner or collaborator; 401 / 404 like the spec routes. Metadata only.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const [records, flows] = await Promise.all([
    latestDesignRecords(prisma, access.project.id),
    latestFlowSetRecord(prisma, access.project.id),
  ])
  const body: DesignList = {
    components: records.map((record) => ({
      nodeId: record.nodeId,
      designId: record.id,
      designType: record.designType,
      basis: record.basis,
      basisHash: record.basisHash,
      createdAt: record.createdAt.toISOString(),
    })),
    flows: flows ? { setId: flows.id, flowCount: flows.flowCount, createdAt: flows.createdAt.toISOString() } : null,
  }
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } })
}
