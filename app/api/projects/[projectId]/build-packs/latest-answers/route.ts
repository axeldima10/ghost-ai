import { notFound, unauthorized } from "@/lib/api-response"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { findLatestBuildPackAnswers } from "@/lib/project-build-packs"
import type { LatestBuildPackAnswers } from "@/types/build-pack"

/**
 * The project's last build pack's questionnaire answers, to prefill the
 * next questionnaire (spec 46), or `{ answers: null }` before the first
 * pack. Owner or collaborator; 401 / 404 like the spec routes.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/build-packs/latest-answers">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const answers = await findLatestBuildPackAnswers(access.project.id)
  return Response.json({ answers } satisfies LatestBuildPackAnswers, {
    headers: { "Cache-Control": "private, no-store" },
  })
}
