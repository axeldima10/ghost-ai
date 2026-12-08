import { toCanvas } from "html-to-image"

import { flowSlug, type CanvasFlow } from "@/lib/canvas-flows"
import {
  encodeFlowVideo,
  MAX_VIDEO_SECONDS,
  VIDEO_FPS,
  VIDEO_PADDING,
  videoBitrate,
  videoTimeline,
  VideoCancelledError,
  type VideoBox,
  type VideoFormat,
  type VideoScene,
  type VideoSize,
  type VideoWorkerRequest,
  type VideoWorkerResponse,
} from "@/lib/flow-video"
import { toProjectSlug } from "@/lib/project-slug"

/**
 * The page side of the animated export (spec 47): what needs the page is
 * prepared here once (the diagram as one static image in the chosen theme,
 * through the spec 43 export pipeline; the caption cards in the app's fonts;
 * the connection paths read from the rendered edges, in flow coordinates),
 * then the frames are drawn and encoded in a worker when the browser allows,
 * otherwise here in small batches. Nothing is uploaded.
 */

export type VideoTheme = "light" | "dark"

/** Largest side of an exported canvas (spec 43's cap). */
const MAX_CANVAS_SIDE = 8192

/** Classes and attributes of play mode, left out of the diagram image. */
const PLAY_CLASSES = ["play-dim", "play-visited", "play-lit"]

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

/** What the canvas gives the export: its viewport, component boxes and edge paths. */
export interface FlowCaptureSource {
  /** The live `.react-flow__viewport`. */
  viewport: HTMLElement
  /** Each component's box, in flow coordinates. */
  boxes: ReadonlyMap<string, VideoBox>
  /** The rendered path of each connection, by edge ID. */
  paths: ReadonlyMap<string, SVGPathElement>
}

/** One caption card: "3 / 9", "Redirect API → URL cache", the action, the details. */
export interface CaptionText {
  kicker: string
  route: string
  action: string
  details: string
}

export interface VideoTexts {
  /** "{project} · From Browser". */
  title: string
  /** One per step of the flow. */
  captions: CaptionText[]
  /** The last frame's card, knowing how many steps were cut for time. */
  final: (cut: number) => { heading: string; lines: string[] }
}

export interface VideoRequest {
  flow: CanvasFlow
  format: VideoFormat
  size: VideoSize
  theme: VideoTheme
  speed: number
  caption: boolean
  texts: VideoTexts
}

/** The first H.264 profile the browser can encode at this size, or null. */
export async function pickH264Codec(width: number, height: number): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null
  // High, Main, then Baseline, at level 4.0 (enough for 1080p30).
  for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.420028"]) {
    try {
      const { supported } = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: videoBitrate(height),
        framerate: 30,
      })
      if (supported) return codec
    } catch {
      // Try the next profile.
    }
  }
  return null
}

/** Resolves CSS colors (tokens, `color-mix`) to values a 2D canvas understands. */
function themeColors(host: HTMLElement) {
  const probe = document.createElement("span")
  host.appendChild(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  }
  const colors = {
    background: read("--bg-base"),
    elevated: read("--bg-elevated"),
    border: read("--border-subtle"),
    primary: read("--text-primary"),
    secondary: read("--text-secondary"),
    muted: read("--text-muted"),
    accent: read("--accent-primary"),
    accentInk: read("--accent-ink"),
  }
  probe.remove()
  return colors
}

type ThemeColors = ReturnType<typeof themeColors>

/**
 * An off-screen copy of the diagram in the chosen theme (a scope class, so
 * the page itself never changes theme), without play mode's dimming.
 */
function themedCopy(viewport: HTMLElement, theme: VideoTheme, width: number, height: number) {
  const host = document.createElement("div")
  host.className = `react-flow ${theme === "dark" ? "dark" : "theme-light"}`
  host.setAttribute("data-exporting", "")
  host.setAttribute("aria-hidden", "true")
  Object.assign(host.style, {
    position: "fixed",
    left: "-100000px",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    overflow: "hidden",
    pointerEvents: "none",
  })
  // The workspace sets the Sketch font on its own root.
  const live = getComputedStyle(viewport)
  for (const variable of ["--font-excalifont"]) {
    const value = live.getPropertyValue(variable)
    if (value) host.style.setProperty(variable, value)
  }
  const copy = viewport.cloneNode(true) as HTMLElement
  copy.querySelectorAll("[data-play]").forEach((element) => element.removeAttribute("data-play"))
  copy
    .querySelectorAll(".react-flow__node")
    .forEach((element) => element.classList.remove(...PLAY_CLASSES))
  host.appendChild(copy)
  document.body.appendChild(host)
  return { host, copy }
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
}

interface Fit {
  scale: number
  x: number
  y: number
}

/** Fits the flow's components into the diagram area with `VIDEO_PADDING` around. */
function fitFlow(boxes: VideoBox[], width: number, height: number): Fit {
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  const scale = Math.min(
    (width - VIDEO_PADDING * 2) / Math.max(right - left, 1),
    (height - VIDEO_PADDING * 2) / Math.max(bottom - top, 1),
    2,
  )
  return {
    scale,
    x: (width - (right - left) * scale) / 2 - left * scale,
    y: (height - (bottom - top) * scale) / 2 - top * scale,
  }
}

function fitBox(box: VideoBox, fit: Fit, pad: number): VideoBox {
  return {
    x: box.x * fit.scale + fit.x - pad,
    y: box.y * fit.scale + fit.y - pad,
    width: box.width * fit.scale + pad * 2,
    height: box.height * fit.scale + pad * 2,
  }
}

/** A path as x, y pairs in frame pixels, about every 3 canvas pixels. */
function samplePath(path: SVGPathElement, fit: Fit): Float32Array {
  const length = path.getTotalLength()
  const count = Math.min(Math.max(Math.ceil(length / 3), 2), 600)
  const points = new Float32Array((count + 1) * 2)
  for (let index = 0; index <= count; index += 1) {
    const point = path.getPointAtLength((index / count) * length)
    points[index * 2] = point.x * fit.scale + fit.x
    points[index * 2 + 1] = point.y * fit.scale + fit.y
  }
  return points
}

interface Fonts {
  sans: string
  mono: string
}

function appFonts(): Fonts {
  const sans = getComputedStyle(document.body).fontFamily || "sans-serif"
  const mono =
    getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim() ||
    "monospace"
  return { sans, mono }
}

/** `text` shortened with "…" to fit `width`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  let end = text.length
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > width) end -= 1
  return `${text.slice(0, end).trimEnd()}…`
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("No 2D context")
  return { canvas, ctx }
}

/** A glass-like card: elevated surface, hairline border, soft shadow. */
function drawCard(
  ctx: CanvasRenderingContext2D,
  colors: ThemeColors,
  box: VideoBox,
  unit: number,
) {
  ctx.save()
  ctx.shadowColor = "rgba(0, 0, 0, 0.18)"
  ctx.shadowBlur = 24 * unit
  ctx.shadowOffsetY = 6 * unit
  ctx.globalAlpha = 0.96
  ctx.fillStyle = colors.elevated
  roundedRect(ctx, box.x, box.y, box.width, box.height, 16 * unit)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.lineWidth = Math.max(1, unit)
  ctx.strokeStyle = colors.border
  roundedRect(ctx, box.x, box.y, box.width, box.height, 16 * unit)
  ctx.stroke()
  ctx.restore()
}

/** One caption card over the bottom band of the frame. */
function captionBitmap(
  text: CaptionText,
  width: number,
  height: number,
  colors: ThemeColors,
  fonts: Fonts,
  unit: number,
) {
  const { canvas, ctx } = newCanvas(width, height)
  const card = { x: 40 * unit, y: 10 * unit, width: width - 80 * unit, height: height - 28 * unit }
  drawCard(ctx, colors, card, unit)
  const inner = 28 * unit
  ctx.textBaseline = "alphabetic"
  ctx.font = `500 ${15 * unit}px ${fonts.mono}`
  ctx.fillStyle = colors.accentInk
  const kickerWidth = ctx.measureText(text.kicker).width
  const lines = [text.route, text.action, text.details].filter(Boolean).length
  const lineHeights = [27, 23, 19].map((value) => value * unit)
  const block = lineHeights.slice(0, lines).reduce((sum, value) => sum + value, 0)
  let y = card.y + (card.height - block) / 2 + 20 * unit
  ctx.fillText(text.kicker, card.x + inner, y)
  const left = card.x + inner + kickerWidth + 20 * unit
  const room = card.x + card.width - inner - left
  ctx.font = `600 ${22 * unit}px ${fonts.sans}`
  ctx.fillStyle = colors.primary
  ctx.fillText(fitText(ctx, text.route, room), left, y)
  if (text.action) {
    y += lineHeights[1]
    ctx.font = `400 ${18 * unit}px ${fonts.sans}`
    ctx.fillStyle = colors.secondary
    ctx.fillText(fitText(ctx, text.action, room), left, y)
  }
  if (text.details) {
    y += lineHeights[2]
    ctx.font = `400 ${14 * unit}px ${fonts.mono}`
    ctx.fillStyle = colors.muted
    ctx.fillText(fitText(ctx, text.details, room), left, y)
  }
  return createImageBitmap(canvas)
}

/** The title card: one line centered over the dimmed diagram. */
function titleBitmap(
  title: string,
  size: VideoSize,
  diagramHeight: number,
  colors: ThemeColors,
  fonts: Fonts,
  unit: number,
) {
  const { canvas, ctx } = newCanvas(size.width, size.height)
  ctx.font = `600 ${34 * unit}px ${fonts.sans}`
  const text = fitText(ctx, title, size.width - 200 * unit)
  const textWidth = ctx.measureText(text).width
  const card = {
    width: textWidth + 80 * unit,
    height: 96 * unit,
    x: (size.width - textWidth - 80 * unit) / 2,
    y: (diagramHeight - 96 * unit) / 2,
  }
  drawCard(ctx, colors, card, unit)
  ctx.fillStyle = colors.primary
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(text, size.width / 2, card.y + card.height / 2)
  return createImageBitmap(canvas)
}

/** The last frame's card, at the bottom: the flow's name and what was left out. */
function finalBitmap(
  final: { heading: string; lines: string[] },
  size: VideoSize,
  colors: ThemeColors,
  fonts: Fonts,
  unit: number,
) {
  const { canvas, ctx } = newCanvas(size.width, size.height)
  const height = (64 + final.lines.length * 24) * unit
  const card = {
    x: 40 * unit,
    y: size.height - height - 18 * unit,
    width: size.width - 80 * unit,
    height,
  }
  drawCard(ctx, colors, card, unit)
  const room = card.width - 56 * unit
  let y = card.y + 40 * unit
  ctx.font = `600 ${22 * unit}px ${fonts.sans}`
  ctx.fillStyle = colors.primary
  ctx.fillText(fitText(ctx, final.heading, room), card.x + 28 * unit, y)
  ctx.font = `400 ${16 * unit}px ${fonts.sans}`
  ctx.fillStyle = colors.muted
  for (const line of final.lines) {
    y += 24 * unit
    ctx.fillText(fitText(ctx, line, room), card.x + 28 * unit, y)
  }
  return createImageBitmap(canvas)
}

/** Height of the caption band at the bottom of the frame, when captions are on. */
function captionBandHeight(size: VideoSize): number {
  return Math.round(size.height * 0.2)
}

/**
 * Everything the frames are drawn from: the diagram image in the chosen
 * theme, fitted to the flow's components, the boxes and paths in frame
 * pixels, the caption, title and last cards.
 */
export async function buildVideoScene(
  source: FlowCaptureSource,
  request: VideoRequest,
  codec: string | null,
): Promise<VideoScene> {
  const { flow, size, format } = request
  if (size.width > MAX_CANVAS_SIDE || size.height > MAX_CANVAS_SIDE) {
    throw new Error("Video size over the canvas limit")
  }
  const unit = size.width / 1280
  const diagramHeight = request.caption ? size.height - captionBandHeight(size) : size.height
  const flowBoxes = flow.componentIds
    .map((id) => source.boxes.get(id))
    .filter((box) => box !== undefined)
  if (flowBoxes.length === 0) throw new Error("The flow's components are not on the canvas")
  const fit = fitFlow(flowBoxes, size.width, diagramHeight)

  const timeline = videoTimeline(flow.steps, request.speed, MAX_VIDEO_SECONDS[format])
  const kept = flow.steps.slice(0, timeline.starts.length)

  const { host, copy } = themedCopy(source.viewport, request.theme, size.width, diagramHeight)
  try {
    await document.fonts.ready
    await nextFrame()
    await nextFrame()
    const colors = themeColors(host)
    const fonts = appFonts()
    await Promise.all([
      document.fonts.load(`600 22px ${fonts.sans}`),
      document.fonts.load(`400 14px ${fonts.mono}`),
    ]).catch(() => undefined)

    const image = await toCanvas(copy, {
      width: size.width,
      height: diagramHeight,
      canvasWidth: size.width,
      canvasHeight: diagramHeight,
      pixelRatio: 1,
      skipAutoScale: true,
      backgroundColor: colors.background,
      filter: isExported,
      style: {
        width: `${size.width}px`,
        height: `${diagramHeight}px`,
        transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})`,
      },
    })
    const base = await createImageBitmap(image)

    const boxes: Record<string, VideoBox> = {}
    for (const id of flow.componentIds) {
      const box = source.boxes.get(id)
      if (box) boxes[id] = fitBox(box, fit, 6 * unit)
    }

    const band = captionBandHeight(size)
    const steps = await Promise.all(
      kept.map(async (step, index) => {
        const path = source.paths.get(step.edgeId)
        return {
          source: step.source,
          target: step.target,
          reversed: step.reversed,
          twoWay: step.twoWay,
          packets: step.flow === "replication" ? (2 as const) : (1 as const),
          hollow: step.flow === "async" || step.flow === "stream",
          path: path ? samplePath(path, fit) : new Float32Array(0),
          caption: request.caption
            ? await captionBitmap(request.texts.captions[index], size.width, band, colors, fonts, unit)
            : null,
        }
      }),
    )

    return {
      format,
      width: size.width,
      height: size.height,
      fps: VIDEO_FPS[format],
      speed: request.speed,
      codec,
      colors: { background: colors.background, accent: colors.accent },
      base,
      boxes,
      entryId: flow.id,
      steps,
      timeline,
      title: await titleBitmap(request.texts.title, size, diagramHeight, colors, fonts, unit),
      final: await finalBitmap(request.texts.final(timeline.cut), size, colors, fonts, unit),
      captionOrigin: { x: 0, y: diagramHeight },
    }
  } finally {
    host.remove()
  }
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

function runInWorker(scene: VideoScene, run: ExportRun): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL("./flow-video.worker.ts", import.meta.url), { type: "module" })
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
      if (message.type === "progress") run.onProgress(message.fraction)
      else if (message.type === "done") {
        stop()
        resolve(message.blob)
      } else {
        stop()
        reject(new Error(message.message))
      }
    }
    // Copied, not transferred: the page can still run it if the worker fails.
    worker.postMessage({ type: "start", scene } satisfies VideoWorkerRequest)
  })
}

function runOnPage(scene: VideoScene, run: ExportRun): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = scene.width
  canvas.height = scene.height
  const ctx = canvas.getContext("2d", { willReadFrequently: scene.format === "gif" })
  if (!ctx) throw new Error("No 2D context")
  return encodeFlowVideo(
    scene,
    { canvas, ctx },
    {
      onProgress: run.onProgress,
      isCancelled: () => run.signal.aborted,
      breathe: () => new Promise((resolve) => setTimeout(resolve, 0)),
    },
  )
}

/** Encodes the scene off the main thread where the browser allows, else here in batches. */
export async function runVideoExport(scene: VideoScene, run: ExportRun): Promise<Blob> {
  if (canUseWorker()) {
    try {
      return await runInWorker(scene, run)
    } catch (error) {
      if (!(error instanceof WorkerUnavailableError)) throw error
    }
  }
  return runOnPage(scene, run)
}

export { VideoCancelledError }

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
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
