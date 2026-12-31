import { del, get, put } from "@vercel/blob"

// Low-level designs in Vercel Blob (spec 53): one private JSON per design at
// `lld/{projectId}/{nodeId}/{designId}.json`, and one per flow set at
// `lld/{projectId}/flows/{setId}.json`. No `server-only`: the `generate-lld`
// task uploads with this and the routes read with it; both need
// `BLOB_READ_WRITE_TOKEN`. Prisma keeps only the blob URL; never send it to a
// client.

const LLD_BLOB_ACCESS = "private"

const LLD_CONTENT_TYPE = "application/json; charset=utf-8"

function designPathname(projectId: string, nodeId: string, designId: string): string {
  return `lld/${projectId}/${encodeURIComponent(nodeId)}/${designId}.json`
}

function flowSetPathname(projectId: string, setId: string): string {
  return `lld/${projectId}/flows/${setId}.json`
}

async function upload(pathname: string, value: unknown): Promise<string> {
  const blob = await put(pathname, JSON.stringify(value), {
    access: LLD_BLOB_ACCESS,
    contentType: LLD_CONTENT_TYPE,
    addRandomSuffix: false,
  })
  return blob.url
}

/** Uploads a design document and returns the blob URL to store as `filePath`. */
export function uploadDesignJson(projectId: string, nodeId: string, designId: string, doc: unknown): Promise<string> {
  return upload(designPathname(projectId, nodeId, designId), doc)
}

/** Uploads a flow set and returns the blob URL to store as `filePath`. */
export function uploadFlowSetJson(projectId: string, setId: string, set: unknown): Promise<string> {
  return upload(flowSetPathname(projectId, setId), set)
}

/** Removes uploaded design files (cleanup, or deleting a removed component's designs). */
export function deleteLldBlobs(urls: readonly string[]): Promise<void> {
  return urls.length > 0 ? del([...urls]) : Promise.resolve()
}

/** A stored JSON document, parsed, or null when the blob is missing. Not validated: callers parse it. */
export async function readLldJson(url: string): Promise<unknown | null> {
  const result = await get(url, { access: LLD_BLOB_ACCESS })
  if (!result || result.statusCode !== 200) return null
  const text = await new Response(result.stream).text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}
