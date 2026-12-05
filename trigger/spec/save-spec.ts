import { logger } from "@trigger.dev/sdk"

import { deleteSpecMarkdown, uploadSpecMarkdown } from "@/lib/spec-storage"

import { getTaskPrisma } from "./prisma"

/**
 * Stores a generated spec: the Markdown goes to Vercel Blob at
 * `specs/{projectId}/{specId}.md`, then a `ProjectSpec` record links its URL
 * to the project. Returns the new spec's ID. If the record cannot be written,
 * the uploaded file is removed so no blob is left without metadata.
 */
export async function saveProjectSpec(
  projectId: string,
  markdown: string,
): Promise<string> {
  const specId = crypto.randomUUID()
  const filePath = await uploadSpecMarkdown(projectId, specId, markdown)

  try {
    await getTaskPrisma().projectSpec.create({
      data: { id: specId, projectId, filePath },
      select: { id: true },
    })
  } catch (error) {
    await removeIfUnrecorded(projectId, specId, filePath)
    throw error
  }

  return specId
}

/**
 * Deletes the uploaded file only once a lookup confirms no `ProjectSpec` row
 * was written (a failed create may still have committed, e.g. on a timeout).
 * If the lookup fails, the file is kept: an orphan blob beats a broken spec.
 */
async function removeIfUnrecorded(
  projectId: string,
  specId: string,
  filePath: string,
): Promise<void> {
  try {
    const existing = await getTaskPrisma().projectSpec.findUnique({
      where: { id: specId },
      select: { id: true },
    })
    if (existing) return
  } catch (checkError) {
    logger.warn("Checking for the spec record failed; keeping its file", {
      projectId,
      specId,
      error: errorMessage(checkError),
    })
    return
  }

  await deleteSpecMarkdown(filePath).catch((cleanupError: unknown) => {
    logger.warn("Removing an unrecorded spec file failed", {
      projectId,
      specId,
      error: errorMessage(cleanupError),
    })
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
