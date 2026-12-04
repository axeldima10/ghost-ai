import "server-only"

import { Prisma } from "@/app/generated/prisma/client"
import { prisma } from "@/lib/prisma"

const collaboratorSelect = { id: true, email: true } as const

export interface CollaboratorRecord {
  id: string
  email: string
}

/** A project's collaborators, oldest invite first. */
export function listCollaborators(
  projectId: string,
): Promise<CollaboratorRecord[]> {
  return prisma.projectCollaborator.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    select: collaboratorSelect,
  })
}

/**
 * Adds a collaborator by (already normalized) email. Returns null when the
 * email is already a collaborator on the project, in any letter case.
 */
export async function addCollaborator(
  projectId: string,
  email: string,
): Promise<CollaboratorRecord | null> {
  const existing = await prisma.projectCollaborator.findFirst({
    where: { projectId, email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  })
  if (existing) return null

  try {
    return await prisma.projectCollaborator.create({
      data: { projectId, email },
      select: collaboratorSelect,
    })
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null
    }
    throw error
  }
}

/** Removes a collaborator from a project; false when nothing matched. */
export async function removeCollaborator(
  projectId: string,
  collaboratorId: string,
): Promise<boolean> {
  const { count } = await prisma.projectCollaborator.deleteMany({
    where: { id: collaboratorId, projectId },
  })
  return count > 0
}
