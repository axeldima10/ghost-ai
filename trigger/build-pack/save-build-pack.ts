import { logger } from "@trigger.dev/sdk"

import type { BuildPackAnswers } from "@/lib/build-pack-input"
import { deleteBuildPackZip, uploadBuildPackZip } from "@/lib/build-pack-storage"
import { zipBuildPack, type BuildPackFile } from "@/lib/build-pack-zip"

import { getTaskPrisma } from "../spec/prisma"

/**
 * Stores a generated pack, as the run's last step: the files go into one zip
 * in Vercel Blob at `build-packs/{projectId}/{packId}.zip`, then one
 * `BuildPack` record links its URL to the project. Returns the new pack's
 * ID. If the record cannot be written, the zip is removed once a lookup
 * confirms no record exists (the spec rule, spec 28).
 */
export async function saveBuildPack(
  projectId: string,
  answers: BuildPackAnswers,
  files: readonly BuildPackFile[],
): Promise<string> {
  const packId = crypto.randomUUID()
  const zip = zipBuildPack(files)
  const filePath = await uploadBuildPackZip(projectId, packId, zip)

  try {
    await getTaskPrisma().buildPack.create({
      data: {
        id: packId,
        projectId,
        layout: answers.layout,
        answers,
        fileCount: files.length,
        filePath,
      },
      select: { id: true },
    })
  } catch (error) {
    await removeIfUnrecorded(projectId, packId, filePath)
    throw error
  }

  return packId
}

/**
 * Deletes the uploaded zip only once a lookup confirms no `BuildPack` row
 * was written (a failed create may still have committed). If the lookup
 * fails, the zip is kept: an orphan blob beats a broken pack.
 */
async function removeIfUnrecorded(projectId: string, packId: string, filePath: string): Promise<void> {
  try {
    const existing = await getTaskPrisma().buildPack.findUnique({
      where: { id: packId },
      select: { id: true },
    })
    if (existing) return
  } catch (checkError) {
    logger.warn("Checking for the build pack record failed; keeping its zip", {
      projectId,
      packId,
      error: errorMessage(checkError),
    })
    return
  }

  await deleteBuildPackZip(filePath).catch((cleanupError: unknown) => {
    logger.warn("Removing an unrecorded build pack zip failed", {
      projectId,
      packId,
      error: errorMessage(cleanupError),
    })
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
