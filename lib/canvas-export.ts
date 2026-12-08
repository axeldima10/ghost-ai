import { toPng, toSvg } from "html-to-image"

/**
 * Canvas export as an image (spec 43): the whole diagram (not just the
 * view), with padding, in the current theme's colors, as PNG (2× pixels,
 * capped for very large canvases) or SVG, on the page background or
 * transparent. Rendered from the live React Flow viewport with
 * `html-to-image`; selection outlines, handles and resize controls are left
 * out.
 */

export const EXPORT_FORMATS = ["png", "svg"] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export interface CanvasExportOptions {
  format: ExportFormat
  transparent: boolean
}

export interface ExportBounds {
  x: number
  y: number
  width: number
  height: number
}

const PADDING = 48
const PIXEL_RATIO = 2
/** Largest side of a PNG, in pixels: browsers refuse bigger canvases. */
const MAX_PNG_SIDE = 8192

const IGNORED_CLASSES = [
  "react-flow__handle",
  "react-flow__resize-control",
  "react-flow__edgeupdater",
]

function isExported(node: Node): boolean {
  if (!(node instanceof Element)) return true
  if (node.hasAttribute("data-export-ignore")) return false
  return !IGNORED_CLASSES.some((name) => node.classList.contains(name))
}

/** The image as a data URL. */
export async function renderCanvasImage(
  viewport: HTMLElement,
  bounds: ExportBounds,
  { format, transparent }: CanvasExportOptions,
): Promise<string> {
  const width = Math.ceil(bounds.width + PADDING * 2)
  const height = Math.ceil(bounds.height + PADDING * 2)
  const background = getComputedStyle(document.documentElement)
    .getPropertyValue("--bg-base")
    .trim()
  const options = {
    width,
    height,
    backgroundColor: transparent ? undefined : background,
    filter: isExported,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${PADDING - bounds.x}px, ${PADDING - bounds.y}px) scale(1)`,
    },
  }
  if (format === "svg") return toSvg(viewport, options)
  const pixelRatio = Math.min(PIXEL_RATIO, MAX_PNG_SIDE / Math.max(width, height))
  return toPng(viewport, { ...options, pixelRatio })
}

/** A file name from the project name: letters, digits and dashes. */
export function exportFileName(projectName: string, format: ExportFormat): string {
  const base =
    projectName
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "canvas"
  return `${base}.${format}`
}

/** Starts the download of a data URL. */
export function downloadDataUrl(dataUrl: string, fileName: string) {
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = fileName
  link.click()
}
