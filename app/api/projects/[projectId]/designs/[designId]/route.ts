import { conflict, jsonError, notFound, unauthorized } from "@/lib/api-response"
import { deleteComponentDesigns, findDesignRecord, readDesignDoc } from "@/lib/lld/records"
import { prisma } from "@/lib/prisma"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { readRoomCanvas } from "@/lib/project-designs"

/**
 * One design document (spec 53), validated again on the way out. Owner or
 * collaborator; a design of another project answers 404 like a missing one.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs/[designId]">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId, designId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const record = await findDesignRecord(prisma, access.project.id, designId)
  if (!record) return notFound()

  try {
    const doc = await readDesignDoc(record.filePath)
    if (!doc) return jsonError(404, "Design not found")
    return Response.json(doc, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("Reading a design from Blob failed", { designId, error })
    return jsonError(502, "Could not load the design")
  }
}

/**
 * Removes every design of a component that is no longer on the canvas
 * ("Removed components"). 409 `component_on_canvas` while it still is.
 */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/projects/[projectId]/designs/[designId]">) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId, designId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const record = await findDesignRecord(prisma, access.project.id, designId)
  if (!record) return notFound()

  try {
    const canvas = await readRoomCanvas(access.project.id)
    if (canvas.nodes.some((node) => node.id === record.nodeId)) return conflict("component_on_canvas")
  } catch (error) {
    console.error("Reading the canvas before deleting a design failed", { designId, error })
    return jsonError(502, "Could not read the canvas")
  }

  const removed = await deleteComponentDesigns(prisma, access.project.id, record.nodeId)
  return Response.json({ removed })
}
