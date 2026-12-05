import { notFound, unauthorized } from "@/lib/api-response"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { listProjectSpecs, specFileName } from "@/lib/project-specs"
import type { ProjectSpecList } from "@/types/spec"

/**
 * Lists a project's generated specs, newest first. Owner or collaborator.
 * Metadata only (`{ specs: [{ id, fileName, createdAt }] }`): content is read
 * through the download route, and blob URLs never reach the client.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/specs">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const records = await listProjectSpecs(access.project.id)
  const specs = records.map((spec) => ({
    id: spec.id,
    fileName: specFileName(access.project.name, spec.createdAt),
    createdAt: spec.createdAt.toISOString(),
  }))
  return Response.json({ specs } satisfies ProjectSpecList, {
    headers: { "Cache-Control": "private, no-store" },
  })
}
