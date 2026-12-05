import { jsonError, notFound, unauthorized } from "@/lib/api-response"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { findProjectSpec, specFileName } from "@/lib/project-specs"
import { openSpecMarkdown, SPEC_CONTENT_TYPE } from "@/lib/spec-storage"

/**
 * Downloads a generated spec as a Markdown attachment. Owner or collaborator
 * only. A project the user cannot open and a spec that is not in that project
 * both answer 404, so neither can be probed. The file is streamed from the
 * private Blob store; its URL never reaches the client.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/specs/[specId]/download">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId, specId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const spec = await findProjectSpec(access.project.id, specId)
  if (!spec) return notFound()

  let body: ReadableStream<Uint8Array> | null
  try {
    body = await openSpecMarkdown(spec.filePath)
  } catch (error) {
    console.error("Reading the spec from Blob failed", { specId, error })
    return jsonError(502, "Could not load the spec")
  }
  if (!body) return jsonError(404, "Spec file not found")

  const fileName = specFileName(access.project.name, spec.createdAt)
  return new Response(body, {
    headers: {
      "Content-Type": SPEC_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
