import "server-only"

import { parseStoredBuildPackAnswers, type BuildPackAnswers } from "@/lib/build-pack-input"
import { prisma } from "@/lib/prisma"
import { toProjectSlug } from "@/lib/project-slug"

/** A pack's record if it belongs to `projectId`, else null. */
export function findBuildPack(projectId: string, packId: string) {
  return prisma.buildPack.findFirst({
    where: { id: packId, projectId },
    select: { id: true, filePath: true, createdAt: true },
  })
}

/** A project's packs, newest first. Metadata only: no blob URL, no answers. */
export function listBuildPacks(projectId: string) {
  return prisma.buildPack.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, layout: true, fileCount: true, createdAt: true },
  })
}

/** The project's last pack's answers (to prefill the next questionnaire), or null. */
export async function findLatestBuildPackAnswers(projectId: string): Promise<BuildPackAnswers | null> {
  const pack = await prisma.buildPack.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { answers: true },
  })
  return pack ? parseStoredBuildPackAnswers(pack.answers) : null
}

/** `{project-name}-build-pack-{yyyy-mm-dd}.zip`, ASCII only. */
export function buildPackFileName(projectName: string, createdAt: Date): string {
  const slug = toProjectSlug(projectName) || "project"
  return `${slug}-build-pack-${createdAt.toISOString().slice(0, 10)}.zip`
}
