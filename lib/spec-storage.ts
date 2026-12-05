import { del, get, put } from "@vercel/blob"

// Generated specs in Vercel Blob. No `server-only`: the `generate-spec` task
// uploads with this and the download route reads with it. Both run on the
// server only and need `BLOB_READ_WRITE_TOKEN`. Prisma keeps only the blob URL
// (`ProjectSpec.filePath`); never send that URL to a client.

/** Specs hold project content, so the store must be private. */
const SPEC_BLOB_ACCESS = "private"

export const SPEC_CONTENT_TYPE = "text/markdown; charset=utf-8"

/** Where a spec lives in the Blob store. */
function specPathname(projectId: string, specId: string): string {
  return `specs/${projectId}/${specId}.md`
}

/** Uploads a spec's Markdown and returns the blob URL to store as `filePath`. */
export async function uploadSpecMarkdown(
  projectId: string,
  specId: string,
  markdown: string,
): Promise<string> {
  const blob = await put(specPathname(projectId, specId), markdown, {
    access: SPEC_BLOB_ACCESS,
    contentType: SPEC_CONTENT_TYPE,
    addRandomSuffix: false,
  })
  return blob.url
}

/** Removes an uploaded spec (cleanup when its record could not be saved). */
export function deleteSpecMarkdown(url: string): Promise<void> {
  return del(url)
}

/** A spec file's content as a stream, or null when the blob is missing. */
export async function openSpecMarkdown(
  url: string,
): Promise<ReadableStream<Uint8Array> | null> {
  const result = await get(url, { access: SPEC_BLOB_ACCESS })
  if (!result || result.statusCode !== 200) return null
  return result.stream
}
