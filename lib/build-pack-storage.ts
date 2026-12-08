import { del, get, put } from "@vercel/blob"

// Build packs in Vercel Blob (spec 46): one private zip per pack at
// `build-packs/{projectId}/{packId}.zip`. No `server-only`: the
// `generate-build-pack` task uploads with this and the routes read with it.
// Both run on the server only and need `BLOB_READ_WRITE_TOKEN`. Prisma keeps
// only the blob URL (`BuildPack.filePath`); never send it to a client.

/** Packs hold project content, so the store must be private. */
const BUILD_PACK_BLOB_ACCESS = "private"

export const BUILD_PACK_CONTENT_TYPE = "application/zip"

function buildPackPathname(projectId: string, packId: string): string {
  return `build-packs/${projectId}/${packId}.zip`
}

/** Uploads a pack's zip and returns the blob URL to store as `filePath`. */
export async function uploadBuildPackZip(
  projectId: string,
  packId: string,
  zip: Uint8Array,
): Promise<string> {
  const blob = await put(buildPackPathname(projectId, packId), Buffer.from(zip), {
    access: BUILD_PACK_BLOB_ACCESS,
    contentType: BUILD_PACK_CONTENT_TYPE,
    addRandomSuffix: false,
  })
  return blob.url
}

/** Removes an uploaded pack (cleanup when its record could not be saved). */
export function deleteBuildPackZip(url: string): Promise<void> {
  return del(url)
}

/** A pack's zip as a stream, or null when the blob is missing. */
export async function openBuildPackZip(url: string): Promise<ReadableStream<Uint8Array> | null> {
  const result = await get(url, { access: BUILD_PACK_BLOB_ACCESS })
  if (!result || result.statusCode !== 200) return null
  return result.stream
}

/** A pack's whole zip in memory (for reading one file), or null when missing. */
export async function readBuildPackZip(url: string): Promise<Uint8Array | null> {
  const stream = await openBuildPackZip(url)
  if (!stream) return null
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
