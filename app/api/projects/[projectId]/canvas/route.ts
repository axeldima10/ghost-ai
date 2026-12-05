import {
  badRequest,
  jsonError,
  notFound,
  unauthorized,
} from "@/lib/api-response"
import {
  downloadCanvasSnapshot,
  uploadCanvasSnapshot,
} from "@/lib/canvas-storage"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { parseSaveCanvasInput } from "@/lib/project-input"
import { getProjectCanvasPath, setProjectCanvasPath } from "@/lib/projects"

/**
 * The project's saved canvas: `{ canvas: { nodes, edges } | null }`, null
 * when nothing has been saved yet; 502 when a recorded save cannot be read.
 * Owner or collaborator only.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/canvas">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  if (!(await getProjectAccess(projectId, identity))) return notFound()

  const canvasUrl = await getProjectCanvasPath(projectId)
  if (!canvasUrl) return Response.json({ canvas: null })

  try {
    const canvas = await downloadCanvasSnapshot(canvasUrl)
    // A recorded save that is missing or invalid is a failure, not "never
    // saved": answering null would let autosave overwrite it.
    if (!canvas) return jsonError(502, "Could not load the saved canvas")
    return Response.json({ canvas })
  } catch (error) {
    console.error("Loading the canvas from Blob failed", error)
    return jsonError(502, "Could not load the saved canvas")
  }
}

/**
 * Saves the canvas: uploads `{ nodes, edges }` to Vercel Blob and stores the
 * blob URL on the project. Owner or collaborator only.
 */
export async function PUT(
  request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/canvas">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseSaveCanvasInput(request)
  if (!input.ok) return badRequest(input.error)

  const { projectId } = await ctx.params
  if (!(await getProjectAccess(projectId, identity))) return notFound()

  let canvasUrl: string
  try {
    canvasUrl = await uploadCanvasSnapshot(projectId, input.value)
  } catch (error) {
    console.error("Saving the canvas to Blob failed", error)
    return jsonError(502, "Could not save the canvas")
  }

  if (!(await setProjectCanvasPath(projectId, canvasUrl))) return notFound()
  return Response.json({ savedAt: new Date().toISOString() })
}
