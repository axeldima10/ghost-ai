import { badRequest, jsonError, notFound, unauthorized } from "@/lib/api-response"
import { readBuildPackZip } from "@/lib/build-pack-storage"
import { isBuildPackPath, listBuildPackFiles, readBuildPackFile } from "@/lib/build-pack-zip"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { findBuildPack } from "@/lib/project-build-packs"
import type { BuildPackFileList } from "@/types/build-pack"

/**
 * A build pack's files, for the preview (spec 46). With `?path=…`, one
 * Markdown file from the zip (`text/markdown`); without it, the list of the
 * zip's files (`{ files }`, in reading order) for the file tree. Owner or
 * collaborator only; 401 / 404 like the download route. The zip is read
 * from the private Blob store on the server; its URL never reaches the client.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/build-packs/[packId]/files">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const path = new URL(request.url).searchParams.get("path")
  if (path !== null && !isBuildPackPath(path)) return badRequest("`path` must be a file of the pack")

  const { projectId, packId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const pack = await findBuildPack(access.project.id, packId)
  if (!pack) return notFound()

  let zip: Uint8Array | null
  try {
    zip = await readBuildPackZip(pack.filePath)
  } catch (error) {
    console.error("Reading the build pack from Blob failed", { packId, error })
    return jsonError(502, "Could not load the build pack")
  }
  if (!zip) return jsonError(404, "Build pack file not found")

  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
  try {
    if (path === null) {
      return Response.json({ files: listBuildPackFiles(zip) } satisfies BuildPackFileList, { headers })
    }
    const content = readBuildPackFile(zip, path)
    if (content === null) return notFound()
    return new Response(content, {
      headers: { ...headers, "Content-Type": "text/markdown; charset=utf-8" },
    })
  } catch (error) {
    console.error("Reading the build pack zip failed", { packId, error })
    return jsonError(502, "Could not read the build pack")
  }
}
