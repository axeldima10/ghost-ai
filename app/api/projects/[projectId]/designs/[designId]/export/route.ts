import { getLocale } from "next-intl/server"

import { jsonError, notFound, unauthorized } from "@/lib/api-response"
import { isLocale, DEFAULT_LOCALE } from "@/lib/i18n/config"
import { designBasisOf, designFreshness } from "@/lib/lld/basis"
import { lldCanvasOf } from "@/lib/lld/canvas"
import { designMarkdown } from "@/lib/lld/markdown"
import { readDesignDoc, readLatestFlowSet } from "@/lib/lld/records"
import { parseDesignBasis } from "@/lib/lld/schema"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { designFileName, MARKDOWN_HEADERS, readRoomCanvas } from "@/lib/project-designs"

/**
 * One component's design as a Markdown attachment (spec 53), in the
 * reader's language, with the flows it takes part in and whether it is up
 * to date. Owner or collaborator.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs/[designId]/export">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId, designId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const record = await prisma.componentDesign.findFirst({
    where: { id: designId, projectId: access.project.id },
    select: { id: true, nodeId: true, filePath: true, basis: true, basisHash: true, createdAt: true },
  })
  if (!record) return notFound()

  try {
    const [doc, flows, canvas] = await Promise.all([
      readDesignDoc(record.filePath),
      readLatestFlowSet(prisma, access.project.id),
      readRoomCanvas(access.project.id),
    ])
    if (!doc) return jsonError(404, "Design not found")
    const freshness = designFreshness(
      { basis: parseDesignBasis(record.basis), basisHash: record.basisHash },
      designBasisOf(canvas.nodes, canvas.edges, record.nodeId),
    )
    const locale = await getLocale()
    const markdown = designMarkdown(doc, {
      locale: isLocale(locale) ? locale : DEFAULT_LOCALE,
      canvas: lldCanvasOf(canvas.nodes, canvas.edges),
      flows,
      state: freshness.state,
    })
    const fileName = designFileName(access.project.name, record.createdAt, doc.name)
    return new Response(markdown, {
      headers: { ...MARKDOWN_HEADERS, "Content-Disposition": `attachment; filename="${fileName}"` },
    })
  } catch (error) {
    console.error("Exporting a design failed", { designId, error })
    return jsonError(502, "Could not export the design")
  }
}
