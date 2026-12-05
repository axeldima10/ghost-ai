import "server-only"

import { prisma } from "@/lib/prisma"
import { toProjectSlug } from "@/lib/project-slug"

/** A spec's record if it belongs to `projectId`, else null. */
export function findProjectSpec(projectId: string, specId: string) {
  return prisma.projectSpec.findFirst({
    where: { id: specId, projectId },
    select: { id: true, filePath: true, createdAt: true },
  })
}

/** A project's spec records, newest first. Metadata only: no blob URL. */
export function listProjectSpecs(projectId: string) {
  return prisma.projectSpec.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  })
}

/** `{project-name}-spec-{yyyy-mm-dd}.md`, ASCII only. */
export function specFileName(projectName: string, createdAt: Date): string {
  const slug = toProjectSlug(projectName) || "project"
  return `${slug}-spec-${createdAt.toISOString().slice(0, 10)}.md`
}
