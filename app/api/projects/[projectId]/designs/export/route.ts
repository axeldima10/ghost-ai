import { getLocale } from "next-intl/server"

import { jsonError, notFound, unauthorized } from "@/lib/api-response"
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config"
import { designBasisOf, designFreshness } from "@/lib/lld/basis"
import { lldCanvasOf } from "@/lib/lld/canvas"
import { allDesignsMarkdown } from "@/lib/lld/markdown"
import { readLatestDesigns, readLatestFlowSet } from "@/lib/lld/records"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { designFileName, MARKDOWN_HEADERS, readRoomCanvas } from "@/lib/project-designs"

/**
 * Every component's latest design and the flows, in one Markdown
 * attachment (spec 53), in the reader's language. Components in canvas
 * order, removed ones last. Owner or collaborator; 404 without designs.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs/export">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  try {
    const [designs, flows, canvas] = await Promise.all([
      readLatestDesigns(prisma, access.project.id),
      readLatestFlowSet(prisma, access.project.id),
      readRoomCanvas(access.project.id),
    ])
    if (designs.length === 0) return notFound()
    const order = new Map(canvas.nodes.map((node, index) => [node.id, index]))
    const items = designs
      .map(({ record, doc }) => ({
        design: doc,
        state: designFreshness(record, designBasisOf(canvas.nodes, canvas.edges, record.nodeId)).state,
        index: order.get(record.nodeId) ?? Number.MAX_SAFE_INTEGER,
      }))
      .sort((a, b) => a.index - b.index)
    const locale = await getLocale()
    const markdown = allDesignsMarkdown(access.project.name, items, flows, {
      locale: isLocale(locale) ? locale : DEFAULT_LOCALE,
      canvas: lldCanvasOf(canvas.nodes, canvas.edges),
    })
    const fileName = designFileName(access.project.name, new Date())
    return new Response(markdown, {
      headers: { ...MARKDOWN_HEADERS, "Content-Disposition": `attachment; filename="${fileName}"` },
    })
  } catch (error) {
    console.error("Exporting the designs failed", { projectId, error })
    return jsonError(502, "Could not export the designs")
  }
}
