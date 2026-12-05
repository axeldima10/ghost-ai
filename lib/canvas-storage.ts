import "server-only"

import { get, put } from "@vercel/blob"

import { parseCanvasSnapshot } from "@/lib/canvas-snapshot"
import type { CanvasSnapshot } from "@/types/canvas"

/** Canvas snapshots hold project content, so the store must be private. */
const CANVAS_BLOB_ACCESS = "private"

/** Where a project's canvas snapshot lives in the Blob store. */
function canvasPathname(projectId: string): string {
  return `canvas/${projectId}.json`
}

/**
 * Writes the project's canvas snapshot to Vercel Blob, replacing the previous
 * one, and returns the blob URL to store on the project record.
 */
export async function uploadCanvasSnapshot(
  projectId: string,
  snapshot: CanvasSnapshot,
): Promise<string> {
  const blob = await put(canvasPathname(projectId), JSON.stringify(snapshot), {
    access: CANVAS_BLOB_ACCESS,
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  })
  return blob.url
}

/**
 * Reads a canvas snapshot from Vercel Blob, bypassing the CDN cache so the
 * latest save is returned. Null when the blob is missing or not a valid canvas.
 */
export async function downloadCanvasSnapshot(
  url: string,
): Promise<CanvasSnapshot | null> {
  const result = await get(url, { access: CANVAS_BLOB_ACCESS, useCache: false })
  if (!result || result.statusCode !== 200) return null

  const text = await new Response(result.stream).text()
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  return parseCanvasSnapshot(json)
}
