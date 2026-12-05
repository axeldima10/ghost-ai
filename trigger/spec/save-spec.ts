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
    await deleteSpecMarkdown(filePath).catch((cleanupError: unknown) => {
      logger.warn("Removing an unrecorded spec file failed", {
        projectId,
        specId,
        error:
          cleanupError instanceof Error
            ? cleanupError.message
            : String(cleanupError),
      })
    })
    throw error
  }

  return specId
}
