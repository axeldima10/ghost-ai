import { nodePalette } from "@/lib/node-colors"
import type { Measure } from "@/lib/video/drawing"
import { VideoCancelledError } from "@/lib/video/encode"
import { charactersOf, fontFamilies, loadVideoFonts, readFontFaces, type PageFamilies, type VideoFontFace } from "@/lib/video/fonts"
import { encoderCandidates, type EncoderSettings, type OutputSize } from "@/lib/video/formats"
import { runVideoJob, type VideoJob, type VideoWorkerResponse } from "@/lib/video/job"
import { layoutVideo, type VideoLayout } from "@/lib/video/layout"
import { fontOf } from "@/lib/video/render"
import { buildScene, type SceneInput } from "@/lib/video/scene"
import { iconKeyOf, type SceneNode, type VideoColors, type VideoScene, type VideoTheme } from "@/lib/video/types"
import { NODE_COLOR_NAMES, NOTE_TONES, type NodeColor, type NoteTone } from "@/types/canvas"

/**
 * The page side of the videos (spec 49): the theme's colors, the text
 * measures, the rasterized icons and what the browser can encode; then runs
 * the export in its worker, or on the page where that is not possible.
 */

/** Any CSS color as `rgb(…)` / `rgba(…)`. */
function toRgb(color: string): string {
  if (/^rgba?\(/.test(color)) return color
  const canvas = document.createElement("canvas")
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new Error("No 2D context")
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return `rgba(${r}, ${g}, ${b}, ${a / 255})`
}

/** The tokens of a theme, whatever theme the page is in. Sketch uses the light ones. */
export function readVideoColors(theme: VideoTheme): VideoColors {
  const host = document.createElement("div")
  host.className = theme === "dark" ? "dark" : "theme-light"
  host.hidden = true
  const probe = document.createElement("span")
  host.append(probe)
  document.body.append(host)
  const read = (value: string) => {
    probe.style.color = value
    return toRgb(getComputedStyle(probe).color)
  }
  const token = (name: string) => read(`var(--${name})`)
  try {
    return {
      dark: theme === "dark",
      base: token("bg-base"),
      elevated: token("bg-elevated"),
      subtle: token("bg-subtle"),
      border: token("border-subtle"),
      primary: token("text-primary"),
      secondary: token("text-secondary"),
      muted: token("text-muted"),
      accent: token("accent-primary"),
      accentInk: token("accent-ink"),
      accentOn: token("accent-on"),
      success: token("state-success"),
      warning: token("state-warning"),
      error: token("state-error"),
      edge: token("canvas-edge"),
      logoBadge: token("logo-badge"),
      nodes: Object.fromEntries(
        NODE_COLOR_NAMES.map((name) => {
          const { fill, stroke, text } = nodePalette(name)
          return [name, { fill: read(fill), stroke: read(stroke), text: read(text) }]
        }),
      ) as Record<NodeColor, VideoColors["nodes"][NodeColor]>,
      notes: Object.fromEntries(
        NOTE_TONES.map((tone) => [
          tone,
          { fill: token(`note-${tone}-fill`), stroke: token(`note-${tone}-stroke`), text: token(`note-${tone}-text`) },
        ]),
      ) as Record<NoteTone, VideoColors["notes"][NoteTone]>,
    }
  } finally {
    host.remove()
  }
}

/** Measures text in the video's fonts, which must be loaded. */
export function createMeasure(theme: VideoTheme): Measure {
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx) throw new Error("No 2D context")
  const families = fontFamilies(theme)
  const widths = new Map<string, number>()
  return (text, font) => {
    const css = fontOf(font, families, theme === "sketch")
    const key = `${css}|${text}`
    let width = widths.get(key)
    if (width === undefined) {
      ctx.font = css
      ctx.textRendering = "geometricPrecision"
      width = ctx.measureText(text).width
      widths.set(key, width)
    }
    return width
  }
}

/** A video ready to draw: the preview and the export share it. */
export interface VideoPlan {
  scene: VideoScene
  layout: VideoLayout
  fonts: VideoFontFace[]
}

/** Builds the scene, loads its fonts, then lays it out with their real widths. */
export async function planVideo(input: Omit<SceneInput, "colors">, families: PageFamilies): Promise<VideoPlan> {
  const scene = buildScene({ ...input, colors: readVideoColors(input.theme) })
  const fonts = readFontFaces(families)
  await loadVideoFonts(fonts, charactersOf(scene), scene.theme)
  return { scene, layout: layoutVideo(scene, createMeasure(scene.theme)), fonts }
}

/** Largest size an icon is drawn at, in design units: 48 at the closest camera. */
const ICON_UNITS = 60

export type IconSvg = (node: SceneNode, colors: VideoColors, theme: VideoTheme) => string | null

/**
 * The scene's icons as bitmaps, at twice their drawn size for this output.
 * Made on the page: a worker can't decode SVG.
 */
export async function rasterizeIcons(
  scene: VideoScene,
  size: { width: number },
  svgOf: IconSvg,
  cache: Map<string, Promise<ImageBitmap>>,
): Promise<[string, ImageBitmap][]> {
  const pixels = Math.min(Math.ceil(((ICON_UNITS * size.width) / scene.frame.width) * 2), 512)
  const wanted = new Map<string, SceneNode>()
  for (const node of scene.nodes) {
    const key = iconKeyOf(node)
    if (key) wanted.set(key, node)
  }
  const icons = await Promise.all(
    [...wanted].map(async ([key, node]) => {
      const svg = svgOf(node, scene.colors, scene.theme)
      if (!svg) return []
      const cacheKey = `${scene.theme}|${pixels}|${key}`
      let bitmap = cache.get(cacheKey)
      if (!bitmap) {
        bitmap = rasterize(svg, pixels)
        bitmap.catch(() => cache.delete(cacheKey))
        cache.set(cacheKey, bitmap)
      }
      return [[key, await bitmap] as [string, ImageBitmap]]
    }),
  )
  return icons.flat()
}

async function rasterize(svg: string, pixels: number): Promise<ImageBitmap> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
  try {
    const image = new Image(pixels, pixels)
    image.src = url
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = pixels
    canvas.height = pixels
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("No 2D context")
    ctx.drawImage(image, 0, 0, pixels, pixels)
    return await createImageBitmap(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The encoder settings this browser supports for a size, best first; none when it can't. */
export async function supportedEncoders(output: OutputSize, fps: number): Promise<EncoderSettings[]> {
  if (typeof VideoEncoder === "undefined") return []
  const checked = await Promise.all(
    encoderCandidates(output, fps).map(async (settings) => {
      try {
        const { supported } = await VideoEncoder.isConfigSupported(settings)
        return supported ? [settings] : []
      } catch {
        return []
      }
    }),
  )
  return checked.flat()
}

export interface ExportRun {
  onProgress: (fraction: number) => void
  signal: AbortSignal
}

/** The worker could not start (no module workers, no 2D `OffscreenCanvas`). */
class WorkerUnavailableError extends Error {}

function canUseWorker(): boolean {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return false
  try {
    return new OffscreenCanvas(1, 1).getContext("2d") !== null
  } catch {
    return false
  }
}

function runInWorker(job: VideoJob, run: ExportRun): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL("./video.worker.ts", import.meta.url), { type: "module" })
    } catch {
      reject(new WorkerUnavailableError())
      return
    }
    let started = false
    const stop = () => {
      worker.terminate()
      run.signal.removeEventListener("abort", abort)
    }
    const abort = () => {
      stop()
      reject(new VideoCancelledError())
    }
    run.signal.addEventListener("abort", abort)
    worker.onerror = (event) => {
      event.preventDefault()
      stop()
      reject(started ? new Error(event.message) : new WorkerUnavailableError())
    }
    worker.onmessage = (event: MessageEvent<VideoWorkerResponse>) => {
      const message = event.data
      started = true
      if (message.type === "progress") {
        run.onProgress(message.fraction)
        return
      }
      stop()
      if (message.type === "done") resolve(message.blob)
      else reject(new Error(message.message))
    }
    // Copied, not transferred: the page can still run it if the worker fails.
    worker.postMessage(job)
  })
}

export function pageCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

/** Makes the file off the main thread where the browser allows, else here in batches. */
export async function exportVideo(job: VideoJob, run: ExportRun): Promise<Blob> {
  if (run.signal.aborted) throw new VideoCancelledError()
  if (canUseWorker()) {
    try {
      return await runInWorker(job, run)
    } catch (error) {
      if (!(error instanceof WorkerUnavailableError)) throw error
    }
  }
  return runVideoJob(job, pageCanvas, {
    onProgress: run.onProgress,
    isCancelled: () => run.signal.aborted,
    breathe: () => new Promise((resolve) => setTimeout(resolve, 0)),
  })
}
