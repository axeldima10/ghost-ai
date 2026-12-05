import "server-only"

import { Prisma } from "@/app/generated/prisma/client"
import { prisma } from "@/lib/prisma"

/** Project fields returned by the project API. */
const projectSelect = {
  id: true,
  ownerId: true,
  name: true,
  description: true,
  status: true,
  canvasJsonPath: true,
  createdAt: true,
  updatedAt: true,
} as const

export function listOwnedProjects(ownerId: string) {
  return prisma.project.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: projectSelect,
  })
}

/** Projects shared with any of `emails` (as a collaborator), newest first. */
export function listSharedProjects(userId: string, emails: string[]) {
  if (emails.length === 0) return Promise.resolve([])
  return prisma.project.findMany({
    where: {
      ownerId: { not: userId },
      collaborators: {
        some: { email: { in: emails, mode: "insensitive" } },
      },
    },
    orderBy: { createdAt: "desc" },
    select: projectSelect,
  })
}

/** A project `userId` owns or that is shared with one of `emails`, else null. */
export function findAccessibleProject(
  projectId: string,
  userId: string,
  emails: string[],
) {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      OR: [
        { ownerId: userId },
        {
          collaborators: {
            some: { email: { in: emails, mode: "insensitive" } },
          },
        },
      ],
    },
    select: projectSelect,
  })
}

/**
 * Creates a project. `id` is the client-chosen room ID, when given; returns
 * null if a project with that ID already exists.
 */
export async function createProject(
  ownerId: string,
  name: string,
  id?: string,
) {
  try {
    return await prisma.project.create({
      data: { ownerId, name, ...(id && { id }) },
      select: projectSelect,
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

export type OwnershipCheck = "owner" | "forbidden" | "not_found"

/** Whether `userId` owns the project. Run before every mutation. */
export async function checkProjectOwnership(
  projectId: string,
  userId: string,
): Promise<OwnershipCheck> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  })
  if (!project) return "not_found"
  return project.ownerId === userId ? "owner" : "forbidden"
}

/**
 * Renames an owned project. The owner is part of the filter too, so a
 * project deleted after the ownership check yields `null`, not an error.
 */
export async function renameOwnedProject(
  projectId: string,
  ownerId: string,
  name: string,
) {
  const { count } = await prisma.project.updateMany({
    where: { id: projectId, ownerId },
    data: { name },
  })
  if (count === 0) return null
  return prisma.project.findFirst({
    where: { id: projectId, ownerId },
    select: projectSelect,
  })
}

/** Deletes an owned project; false when nothing matched. */
export async function deleteOwnedProject(
  projectId: string,
  ownerId: string,
): Promise<boolean> {
  const { count } = await prisma.project.deleteMany({
    where: { id: projectId, ownerId },
  })
  return count > 0
}

/** The project's saved canvas blob URL; null when it has none or is missing. */
export async function getProjectCanvasPath(
  projectId: string,
): Promise<string | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { canvasJsonPath: true },
  })
  return project?.canvasJsonPath ?? null
}

/** Records the project's canvas blob URL; false when the project is gone. */
export async function setProjectCanvasPath(
  projectId: string,
  canvasJsonPath: string,
): Promise<boolean> {
  const { count } = await prisma.project.updateMany({
    where: { id: projectId },
    data: { canvasJsonPath },
  })
  return count > 0
}
