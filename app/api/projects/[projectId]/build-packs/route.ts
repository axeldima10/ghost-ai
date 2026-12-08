import { notFound, unauthorized } from "@/lib/api-response"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { buildPackFileName, listBuildPacks } from "@/lib/project-build-packs"
import type { BuildPackList } from "@/types/build-pack"

/**
 * Lists a project's build packs, newest first (spec 46). Owner or
 * collaborator; 401 / 404 like the spec routes. Metadata only
 * (`{ buildPacks: [{ id, layout, fileCount, createdAt, fileName }] }`):
 * blob URLs never reach the client.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/build-packs">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const records = await listBuildPacks(access.project.id)
  const buildPacks = records.map((pack) => ({
    id: pack.id,
    layout: pack.layout,
    fileCount: pack.fileCount,
    createdAt: pack.createdAt.toISOString(),
    fileName: buildPackFileName(access.project.name, pack.createdAt),
  }))
  return Response.json({ buildPacks } satisfies BuildPackList, {
    headers: { "Cache-Control": "private, no-store" },
  })
}
