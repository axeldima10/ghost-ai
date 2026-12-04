import { auth } from "@clerk/nextjs/server"

import { badRequest, conflict, unauthorized } from "@/lib/api-response"
import { parseCreateProjectInput } from "@/lib/project-input"
import { createProject, listOwnedProjects } from "@/lib/projects"

/** Lists the signed-in user's own projects, newest first. */
export async function GET() {
  const { userId } = await auth()
  if (!userId) return unauthorized()

  const projects = await listOwnedProjects(userId)
  return Response.json({ projects })
}

/**
 * Creates a project owned by the signed-in user.
 * Body: `{ name?: string, id?: string }`; `id` is the room ID chosen by the client.
 */
export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return unauthorized()

  const input = await parseCreateProjectInput(request)
  if (!input.ok) return badRequest(input.error)

  const { name, id } = input.value
  const project = await createProject(userId, name, id)
  if (!project) return conflict("A project with this ID already exists")
  return Response.json({ project }, { status: 201 })
}
