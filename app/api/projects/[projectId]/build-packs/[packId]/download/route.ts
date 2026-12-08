import { jsonError, notFound, unauthorized } from "@/lib/api-response"
import { BUILD_PACK_CONTENT_TYPE, openBuildPackZip } from "@/lib/build-pack-storage"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { buildPackFileName, findBuildPack } from "@/lib/project-build-packs"

/**
 * Downloads a build pack as a zip attachment (spec 46). Owner or
 * collaborator only. A project the user cannot open and a pack that is not
 * in that project both answer 404. The zip is streamed from the private
 * Blob store; its URL never reaches the client.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/build-packs/[packId]/download">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId, packId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const pack = await findBuildPack(access.project.id, packId)
  if (!pack) return notFound()

  let body: ReadableStream<Uint8Array> | null
  try {
    body = await openBuildPackZip(pack.filePath)
  } catch (error) {
    console.error("Reading the build pack from Blob failed", { packId, error })
    return jsonError(502, "Could not load the build pack")
  }
  if (!body) return jsonError(404, "Build pack file not found")

  const fileName = buildPackFileName(access.project.name, pack.createdAt)
  return new Response(body, {
    headers: {
      "Content-Type": BUILD_PACK_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
