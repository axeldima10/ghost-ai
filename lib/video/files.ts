import { flowSlug } from "@/lib/canvas-flows"
import { toProjectSlug } from "@/lib/project-slug"
import type { VideoFormat } from "@/lib/video/formats"

/** The exported file: its name and its download (specs 47, 49). */

function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `{project-slug}-{flow-slug}-{yyyy-mm-dd}.mp4` (or `.gif`). */
export function videoFileName(
  projectName: string,
  flowName: string,
  format: VideoFormat,
  date: Date = new Date(),
): string {
  const project = toProjectSlug(projectName) || "canvas"
  return `${project}-${flowSlug(flowName)}-${localDate(date)}.${format}`
}

/** Starts the download of a file made in the browser. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  // A large file takes a moment to be handed over.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
