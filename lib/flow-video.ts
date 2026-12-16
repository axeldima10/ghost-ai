import { applyPalette, GIFEncoder, quantize } from "gifenc"
import { ArrayBufferTarget, Muxer } from "mp4-muxer"

import { packetProgress, REPLICATION_LAG, STEP_TRAVEL_MS, stepTravelMs } from "@/lib/flow-timing"
import { loopPeriodMs, TITLE_FADE_SECONDS, type StoryKind, type StoryStep, type StoryTimeline } from "@/lib/story"

/**
 * The animated export (specs 47, 47b, 47c), drawn frame by frame on a 2D
 * canvas (never captured from the page) and encoded in the browser: MP4
 * (H.264 through WebCodecs, muxed with `mp4-muxer`) or GIF (`gifenc`, one
 * palette per export). Nothing is uploaded.
 *
 * This module runs in a worker (`flow-video.worker.ts`, on an
 * `OffscreenCanvas`) or on the page in small batches. Everything that needs
 * the page (the backdrop, the diagram layers, the overlays rendered from
 * HTML in the app's fonts, the connection paths) is prepared beforehand by
 * `flow-video-capture.ts` and handed over as a `VideoScene`.
 */

export const VIDEO_FORMATS = ["mp4", "gif"] as const
export type VideoFormat = (typeof VIDEO_FORMATS)[number]

export interface VideoSize {
  id: "720" | "1080" | "540"
  width: number
  height: number
}

export const VIDEO_SIZES: Record<VideoFormat, readonly VideoSize[]> = {
  mp4: [
    { id: "720", width: 1280, height: 720 },
    { id: "1080", width: 1920, height: 1080 },
  ],
  gif: [{ id: "540", width: 960, height: 540 }],
}

export const VIDEO_SPEEDS = [0.5, 1, 2] as const
export type VideoSpeed = (typeof VIDEO_SPEEDS)[number]

export const VIDEO_FPS: Record<VideoFormat, number> = { mp4: 30, gif: 15 }

/** Longest file, in seconds (spec 47c); past it, steps are cut and the end card says so. */
export const MAX_VIDEO_SECONDS: Record<VideoFormat, number> = { mp4: 180, gif: 60 }

/** H.264 bit rate per frame height. Diagrams are flat and compress well. */
export function videoBitrate(height: number): number {
  return height >= 1080 ? 8_000_000 : 4_000_000
}

/**
 * A GIF frame's delay. GIFs store delays in hundredths of a second, so 15 fps
 * alternates 60 and 70 ms frames; the running total stays on time.
 */
export function gifDelayMs(frame: number, fps: number): number {
  return (Math.round(((frame + 1) * 100) / fps) - Math.round((frame * 100) / fps)) * 10
}

export interface VideoBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * A piece of the frame rendered from HTML (title, caption, role callout,
 * lesson panel…). An overlay whose key the previous part of the video did
 * not show fades in and rises when it appears.
 */
export interface VideoOverlay {
  key: string
  bitmap: ImageBitmap
  x: number
  y: number
  /** Seconds to wait before it appears (role callouts wait for the camera). */
  delay?: number
}

/**
 * Where the diagram is looked at from: a frame pixel `p` of the diagram
 * is drawn at `p × scale + (x, y)`. The camera frames what is shown so far
 * (spec 47c), so the first steps are large and readable.
 */
export interface VideoCamera {
  scale: number
  x: number
  y: number
}

export const IDENTITY_CAMERA: VideoCamera = { scale: 1, x: 0, y: 0 }

export interface VideoSceneStep extends StoryStep {
  overlays: VideoOverlay[]
  camera: VideoCamera
}

/**
 * A transparent layer of the diagram, cropped to `box` (frame pixels) and
 * rendered `VideoScene.layerScale` times larger, so the camera can zoom in.
 */
export interface VideoLayer {
  box: VideoBox
  bitmap: ImageBitmap
}

/** A zone, drawn from its own layer (never with its other members). */
export interface VideoZone {
  id: string
  box: VideoBox
  layer: VideoLayer
}

/** The progress bar: one segment per kept step. */
export interface VideoProgress {
  x: number
  y: number
  width: number
  height: number
  gap: number
}

/** Everything the frames are drawn from. */
export interface VideoScene {
  kind: StoryKind
  format: VideoFormat
  width: number
  height: number
  fps: number
  /** Playback speed (0.5×, 1× or 2×) of the steps. */
  speed: number
  /** The H.264 codec string chosen on the page (MP4 only). */
  codec: string | null
  colors: { background: string; accent: string; edge: string; track: string; veil: string }
  /** The frame's background: base color, accent glows and dots. */
  backdrop: ImageBitmap
  /** Every element but zones. */
  base: VideoLayer
  /** How much larger than the frame the layers are rendered. */
  layerScale: number
  /** Each element's box in frame pixels (zones excepted). */
  boxes: Record<string, VideoBox>
  /** Outer zones first. */
  zones: VideoZone[]
  /** Each connection's drawn path, x, y pairs in frame pixels (its own direction). */
  paths: Record<string, Float32Array>
  /** The kept steps only. */
  steps: VideoSceneStep[]
  timeline: StoryTimeline
  progress: VideoProgress | null
  title: VideoOverlay[]
  /** One list per interlude of the timeline. */
  interludes: VideoOverlay[][]
  end: VideoOverlay[]
  /** The diagram is drawn inside this box on the steps (clear of the caption and panel). */
  clip: VideoBox
  /** On the end card, the diagram area (`from`) is drawn faded into `to`. */
  endDiagram: { from: VideoBox; to: VideoBox }
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type AnyCanvas = OffscreenCanvas | HTMLCanvasElement

/** Elements reached earlier, around the current hop. */
const VISITED_ALPHA = 0.72
/** How long an element takes to appear, and its halo to fade (1× ms). */
const APPEAR_MS = 450
const HALO_MS = 1300
/** The camera moves to its next framing over this time (real time). */
const CAMERA_SECONDS = 0.8
/** Overlays fade in and rise 8 px over 300 ms (real time). */
const OVERLAY_IN_SECONDS = 0.3
const OVERLAY_RISE = 8

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

function easeOut(t: number): number {
  return 1 - (1 - clamp01(t)) ** 3
}

/** Cumulative lengths along a path, for packets moving at even speed. */
function pathLengths(path: Float32Array): Float32Array {
  const lengths = new Float32Array(path.length / 2)
  for (let index = 1; index < lengths.length; index += 1) {
    const dx = path[index * 2] - path[index * 2 - 2]
    const dy = path[index * 2 + 1] - path[index * 2 - 1]
    lengths[index] = lengths[index - 1] + Math.hypot(dx, dy)
  }
  return lengths
}

function pointAt(path: Float32Array, lengths: Float32Array, fraction: number) {
  const total = lengths[lengths.length - 1] ?? 0
  const wanted = clamp01(fraction) * total
  let index = 1
  while (index < lengths.length - 1 && lengths[index] < wanted) index += 1
  const before = lengths[index - 1] ?? 0
  const span = (lengths[index] ?? before) - before
  const t = span > 0 ? (wanted - before) / span : 0
  return {
    x: path[(index - 1) * 2] + (path[index * 2] - path[(index - 1) * 2]) * t,
    y: path[(index - 1) * 2 + 1] + (path[index * 2 + 1] - path[(index - 1) * 2 + 1]) * t,
  }
}

function scratchCanvas(width: number, height: number): { canvas: AnyCanvas; ctx: Context2D } {
  const canvas: AnyCanvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d") as Context2D | null
  if (!ctx) throw new Error("No 2D context")
  return { canvas, ctx }
}

/** A part of the video in time. */
type Part =
  | { kind: "title"; start: number; end: number; overlays: VideoOverlay[] }
  | { kind: "interlude"; start: number; end: number; overlays: VideoOverlay[]; after: number }
  | { kind: "step"; start: number; end: number; overlays: VideoOverlay[]; index: number }
  | { kind: "end"; start: number; end: number; overlays: VideoOverlay[] }

/** What the diagram shows at a moment. */
interface DiagramState {
  shown: ReadonlySet<string>
  fresh: ReadonlySet<string>
  step: VideoSceneStep | null
  /** 1× ms into the step. */
  ms: number
  camera: VideoCamera
}

function mixCamera(from: VideoCamera, to: VideoCamera, t: number): VideoCamera {
  const e = t >= 1 ? 1 : t <= 0 ? 0 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
  return { scale: from.scale + (to.scale - from.scale) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }
}

/** Draws frames of a scene at any time. */
export class FlowFrameRenderer {
  private readonly lengths: Record<string, Float32Array> = {}
  private readonly unit: number
  private readonly parts: Part[]
  private readonly previousKeys: Set<string>[]
  private endImage: AnyCanvas | null = null

  constructor(private readonly scene: VideoScene) {
    for (const [id, path] of Object.entries(scene.paths)) this.lengths[id] = pathLengths(path)
    this.unit = scene.width / 1280
    const { timeline } = scene
    const parts: Part[] = [{ kind: "title", ...timeline.title, overlays: scene.title }]
    timeline.steps.forEach((span, index) => {
      const at = timeline.interludes.findIndex((interlude) => interlude.end === span.start)
      if (at >= 0 && index > 0) {
        parts.push({ kind: "interlude", ...timeline.interludes[at], overlays: scene.interludes[at] ?? [], after: index - 1 })
      }
      parts.push({ kind: "step", ...span, overlays: scene.steps[index].overlays, index })
    })
    parts.push({ kind: "end", ...timeline.end, overlays: scene.end })
    this.parts = parts
    this.previousKeys = parts.map((_, index) => new Set(index > 0 ? parts[index - 1].overlays.map((item) => item.key) : []))
  }

  /** Draws the frame at `seconds` from the start. */
  draw(ctx: Context2D, seconds: number) {
    const at = this.parts.findIndex((part) => seconds < part.end)
    const partIndex = at < 0 ? this.parts.length - 1 : at
    const part = this.parts[partIndex]
    ctx.save()
    ctx.globalAlpha = 1
    ctx.drawImage(this.scene.backdrop, 0, 0)
    this.drawPart(ctx, part, partIndex, seconds)
    // The title fades into what follows.
    const since = seconds - this.scene.timeline.title.end
    if (partIndex === 1 && since < TITLE_FADE_SECONDS) {
      ctx.globalAlpha = 1 - easeOut(since / TITLE_FADE_SECONDS)
      ctx.drawImage(this.scene.backdrop, 0, 0)
      this.drawOverlays(ctx, this.parts[0], 0, Infinity)
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }

  private drawPart(ctx: Context2D, part: Part, partIndex: number, seconds: number) {
    const { scene } = this
    const into = seconds - part.start
    if (part.kind === "step") {
      const step = scene.steps[part.index]
      const ms = into * 1000 * scene.speed
      const from = scene.steps[part.index - 1]?.camera ?? step.camera
      const camera = mixCamera(from, step.camera, into / CAMERA_SECONDS)
      this.diagram(ctx, { shown: new Set(step.shown), fresh: new Set(step.fresh), step, ms, camera })
      this.drawOverlays(ctx, part, partIndex, into)
      this.drawProgress(ctx, part.index, Math.min(ms / step.durationMs, 1))
    } else if (part.kind === "interlude") {
      const before = scene.steps[part.after]
      this.diagram(ctx, { shown: new Set(before.shown), fresh: new Set(), step: null, ms: 0, camera: before.camera })
      ctx.globalAlpha = easeOut(into / OVERLAY_IN_SECONDS) * 0.6
      ctx.fillStyle = scene.colors.veil
      ctx.fillRect(0, 0, scene.width, scene.height)
      ctx.globalAlpha = 1
      this.drawOverlays(ctx, part, partIndex, into)
    } else if (part.kind === "end") {
      this.drawEndDiagram(ctx, into)
      this.drawOverlays(ctx, part, partIndex, into)
    } else {
      this.drawOverlays(ctx, part, partIndex, Infinity)
    }
  }

  private drawOverlays(ctx: Context2D, part: Part, partIndex: number, into: number) {
    const before = this.previousKeys[partIndex]
    const alpha = ctx.globalAlpha
    for (const overlay of part.overlays) {
      const t = before.has(overlay.key) ? 1 : easeOut((into - (overlay.delay ?? 0)) / OVERLAY_IN_SECONDS)
      if (t <= 0) continue
      ctx.globalAlpha = alpha * t
      ctx.drawImage(overlay.bitmap, overlay.x, overlay.y + (1 - t) * OVERLAY_RISE * this.unit)
    }
    ctx.globalAlpha = alpha
  }

  /** One segment per kept step; done ones tinted, the current one filling. */
  private drawProgress(ctx: Context2D, current: number, fraction: number) {
    const { progress, colors, steps } = this.scene
    if (!progress || steps.length === 0) return
    const count = steps.length
    const segment = (progress.width - progress.gap * (count - 1)) / count
    const radius = progress.height / 2
    for (let index = 0; index < count; index += 1) {
      const x = progress.x + index * (segment + progress.gap)
      ctx.beginPath()
      ctx.roundRect(x, progress.y, segment, progress.height, radius)
      if (index < current) {
        ctx.globalAlpha = 0.45
        ctx.fillStyle = colors.accent
      } else {
        ctx.globalAlpha = 1
        ctx.fillStyle = colors.track
      }
      ctx.fill()
      if (index === current) {
        ctx.globalAlpha = 1
        ctx.fillStyle = colors.accent
        ctx.beginPath()
        ctx.roundRect(x, progress.y, Math.max(segment * fraction, progress.height), progress.height, radius)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
  }

  /** The built diagram, faded on the right of the end card (drawn once, then reused). */
  private drawEndDiagram(ctx: Context2D, into: number) {
    const { scene } = this
    const last = scene.steps.at(-1)
    if (!last) return
    if (!this.endImage) {
      const { from } = scene.endDiagram
      const full = scratchCanvas(scene.width, scene.height)
      this.diagram(full.ctx, { shown: new Set(last.shown), fresh: new Set(), step: null, ms: 0, camera: IDENTITY_CAMERA })
      const cut = scratchCanvas(Math.max(1, Math.round(from.width)), Math.max(1, Math.round(from.height)))
      cut.ctx.drawImage(full.canvas, from.x, from.y, from.width, from.height, 0, 0, from.width, from.height)
      cut.ctx.globalCompositeOperation = "destination-in"
      const fade = cut.ctx.createLinearGradient(0, 0, from.width, 0)
      fade.addColorStop(0, "rgba(0,0,0,0)")
      fade.addColorStop(0.35, "rgba(0,0,0,1)")
      cut.ctx.fillStyle = fade
      cut.ctx.fillRect(0, 0, from.width, from.height)
      this.endImage = cut.canvas
    }
    const { to } = scene.endDiagram
    ctx.globalAlpha = 0.9 * easeOut(into / 0.6)
    ctx.drawImage(this.endImage, to.x, to.y, to.width, to.height)
    ctx.globalAlpha = 1
  }

  /** Zones, travelled connections, elements, then the current connection and its packets. */
  private diagram(ctx: Context2D, state: DiagramState) {
    const { scene } = this
    const { shown, fresh, step, ms, camera } = state
    const appear = easeOut(ms / APPEAR_MS)
    ctx.save()
    if (camera !== IDENTITY_CAMERA) {
      ctx.beginPath()
      ctx.rect(scene.clip.x, scene.clip.y, scene.clip.width, scene.clip.height)
      ctx.clip()
    }
    ctx.transform(camera.scale, 0, 0, camera.scale, camera.x, camera.y)
    const active = new Set(step?.active.map((packet) => packet.edgeId) ?? [])
    const lit = new Set(step?.lit ?? [])
    const fadeOthers = step !== null && !step.loop

    for (const zone of scene.zones) {
      if (!shown.has(zone.id)) continue
      this.copy(ctx, zone.layer.box, fresh.has(zone.id) ? appear : 1, zone.layer, fresh.has(zone.id) ? 0.97 + 0.03 * appear : 1)
    }
    for (const id of shown) {
      if (active.has(id) || !scene.paths[id]) continue
      this.stroke(ctx, scene.paths[id], scene.colors.edge, 1.5, fresh.has(id) ? 0.9 * appear : 0.9, false)
    }
    for (const id of shown) {
      const box = scene.boxes[id]
      if (!box) continue
      if (fresh.has(id)) {
        this.copy(ctx, box, appear, scene.base, 0.94 + 0.06 * appear)
        this.halo(ctx, box, 1 - clamp01(ms / HALO_MS))
      } else {
        this.copy(ctx, box, fadeOthers && !lit.has(id) ? VISITED_ALPHA : 1, scene.base, 1)
      }
    }
    if (step) {
      for (const packet of step.active) {
        const path = scene.paths[packet.edgeId]
        if (path) this.stroke(ctx, path, scene.colors.accent, 3, 1, true)
      }
      this.packets(ctx, step, ms)
    }
    ctx.restore()
  }

  /** A region of a layer (frame pixels), faded and scaled around its center. */
  private copy(ctx: Context2D, box: VideoBox, alpha: number, layer: VideoLayer, scale: number) {
    if (alpha <= 0) return
    const ratio = this.scene.layerScale
    const left = Math.max(box.x, layer.box.x)
    const top = Math.max(box.y, layer.box.y)
    const right = Math.min(box.x + box.width, layer.box.x + layer.box.width)
    const bottom = Math.min(box.y + box.height, layer.box.y + layer.box.height)
    const width = right - left
    const height = bottom - top
    if (width <= 0 || height <= 0) return
    const dw = width * scale
    const dh = height * scale
    ctx.globalAlpha = alpha
    ctx.drawImage(
      layer.bitmap,
      (left - layer.box.x) * ratio,
      (top - layer.box.y) * ratio,
      width * ratio,
      height * ratio,
      left + (width - dw) / 2,
      top + (height - dh) / 2,
      dw,
      dh,
    )
    ctx.globalAlpha = 1
  }

  /** The accent ring around an element that just appeared. */
  private halo(ctx: Context2D, box: VideoBox, alpha: number) {
    if (alpha <= 0) return
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = this.scene.colors.accent
    ctx.lineWidth = 2.5 * this.unit
    ctx.shadowColor = this.scene.colors.accent
    ctx.shadowBlur = 18 * this.unit
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.width, box.height, 12 * this.unit)
    ctx.stroke()
    ctx.restore()
  }

  /** A connection's line with its arrowhead at the end of its drawn path. */
  private stroke(ctx: Context2D, path: Float32Array, color: string, width: number, alpha: number, glow: boolean) {
    if (path.length < 4 || alpha <= 0) return
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = width * this.unit
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    if (glow) {
      ctx.shadowColor = color
      ctx.shadowBlur = 14 * this.unit
    }
    ctx.beginPath()
    ctx.moveTo(path[0], path[1])
    for (let index = 2; index < path.length; index += 2) ctx.lineTo(path[index], path[index + 1])
    ctx.stroke()
    const end = path.length - 2
    let from = end - 2
    while (from > 0 && Math.hypot(path[end] - path[from], path[end + 1] - path[from + 1]) < 4) from -= 2
    const angle = Math.atan2(path[end + 1] - path[from + 1], path[end] - path[from])
    const size = (6 + width * 1.5) * this.unit
    ctx.beginPath()
    ctx.moveTo(path[end], path[end + 1])
    ctx.lineTo(path[end] - size * Math.cos(angle - 0.45), path[end + 1] - size * Math.sin(angle - 0.45))
    ctx.lineTo(path[end] - size * Math.cos(angle + 0.45), path[end + 1] - size * Math.sin(angle + 0.45))
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  /** One hop travelled once, or a route travelled again and again (a lesson). */
  private packets(ctx: Context2D, step: VideoSceneStep, ms: number) {
    if (step.active.length === 0) return
    if (!step.loop) {
      const [packet] = step.active
      this.packet(ctx, packet, Math.min(ms, stepTravelMs(packet)))
      return
    }
    const lap = ms % loopPeriodMs(step)
    const at = Math.floor(lap / STEP_TRAVEL_MS)
    const packet = step.active[at]
    if (packet) this.packet(ctx, packet, lap - at * STEP_TRAVEL_MS)
  }

  private packet(ctx: Context2D, packet: VideoSceneStep["active"][number], ms: number) {
    const path = this.scene.paths[packet.edgeId]
    const lengths = this.lengths[packet.edgeId]
    if (!path || !lengths || path.length < 4) return
    const radius = 7 * this.unit
    for (let index = 0; index < packet.packets; index += 1) {
      const lag = index * REPLICATION_LAG * STEP_TRAVEL_MS
      const point = pointAt(path, lengths, packetProgress(packet, Math.max(ms - lag, 0)))
      ctx.save()
      ctx.shadowColor = this.scene.colors.accent
      ctx.shadowBlur = 14 * this.unit
      ctx.beginPath()
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
      if (packet.hollow) {
        ctx.fillStyle = this.scene.colors.background
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.lineWidth = 3 * this.unit
        ctx.strokeStyle = this.scene.colors.accent
        ctx.stroke()
      } else {
        ctx.fillStyle = this.scene.colors.accent
        ctx.fill()
      }
      ctx.restore()
    }
  }
}

/** A drawing surface: an `OffscreenCanvas` in a worker, a canvas element on the page. */
export interface FrameSurface {
  canvas: OffscreenCanvas | HTMLCanvasElement
  ctx: Context2D
}

export interface EncodeHooks {
  /** Share of the frames done, 0 to 1. */
  onProgress: (fraction: number) => void
  /** Checked between frames: stops the export. */
  isCancelled: () => boolean
  /** Called every few frames on the page, to let it breathe. */
  breathe?: () => Promise<void>
}

export class VideoCancelledError extends Error {
  constructor() {
    super("Video export cancelled")
    this.name = "VideoCancelledError"
  }
}

/** Frames between progress reports and pauses. */
const BATCH = 4

/** Encodes the whole scene into a file. */
export async function encodeFlowVideo(
  scene: VideoScene,
  surface: FrameSurface,
  hooks: EncodeHooks,
): Promise<Blob> {
  return scene.format === "mp4" ? encodeMp4(scene, surface, hooks) : encodeGif(scene, surface, hooks)
}

function frameCount(scene: VideoScene): number {
  return Math.max(1, Math.round(scene.timeline.total * scene.fps))
}

async function checkpoint(frame: number, total: number, hooks: EncodeHooks) {
  if (hooks.isCancelled()) throw new VideoCancelledError()
  if (frame % BATCH === 0) {
    hooks.onProgress(frame / total)
    await hooks.breathe?.()
    if (hooks.isCancelled()) throw new VideoCancelledError()
  }
}

async function encodeMp4(scene: VideoScene, surface: FrameSurface, hooks: EncodeHooks): Promise<Blob> {
  if (!scene.codec || typeof VideoEncoder === "undefined") throw new Error("H.264 encoding unavailable")
  const renderer = new FlowFrameRenderer(scene)
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: scene.width, height: scene.height, frameRate: scene.fps },
    fastStart: "in-memory",
  })
  let failure: unknown = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      failure = error
    },
  })
  encoder.configure({
    codec: scene.codec,
    width: scene.width,
    height: scene.height,
    bitrate: videoBitrate(scene.height),
    framerate: scene.fps,
  })
  const total = frameCount(scene)
  const frameMicros = 1_000_000 / scene.fps
  try {
    for (let frame = 0; frame < total; frame += 1) {
      await checkpoint(frame, total, hooks)
      if (failure) throw failure
      renderer.draw(surface.ctx, frame / scene.fps)
      const videoFrame = new VideoFrame(surface.canvas, {
        timestamp: Math.round(frame * frameMicros),
        duration: Math.round(frameMicros),
      })
      encoder.encode(videoFrame, { keyFrame: frame % (scene.fps * 2) === 0 })
      videoFrame.close()
      while (encoder.encodeQueueSize > 8) {
        await new Promise((resolve) => encoder.addEventListener("dequeue", resolve, { once: true }))
      }
    }
    await encoder.flush()
    if (failure) throw failure
  } finally {
    if (encoder.state !== "closed") encoder.close()
  }
  muxer.finalize()
  hooks.onProgress(1)
  return new Blob([muxer.target.buffer], { type: "video/mp4" })
}

/** Frames sampled to build the GIF's one palette: the cards and a few steps. */
function paletteSampleTimes(scene: VideoScene): number[] {
  const { timeline } = scene
  const middle = (span: { start: number; end: number }) => (span.start + span.end) / 2
  const times = [middle(timeline.title), middle(timeline.end), ...timeline.interludes.map(middle)]
  const picks = Math.min(timeline.steps.length, 6)
  for (let pick = 0; pick < picks; pick += 1) {
    times.push(middle(timeline.steps[Math.floor((pick * timeline.steps.length) / picks)]))
  }
  return times
}

async function encodeGif(scene: VideoScene, surface: FrameSurface, hooks: EncodeHooks): Promise<Blob> {
  const renderer = new FlowFrameRenderer(scene)
  const { width, height } = scene
  // One palette for the whole export, from a few representative frames
  // (every 4th pixel of each).
  const times = paletteSampleTimes(scene)
  const pixels = width * height
  const sample = new Uint8Array(Math.ceil(pixels / 4) * 4 * times.length)
  let offset = 0
  for (const time of times) {
    renderer.draw(surface.ctx, time)
    const { data } = surface.ctx.getImageData(0, 0, width, height)
    for (let pixel = 0; pixel < pixels; pixel += 4) {
      sample.set(data.subarray(pixel * 4, pixel * 4 + 4), offset)
      offset += 4
    }
    await hooks.breathe?.()
  }
  const palette = quantize(sample.subarray(0, offset), 256)

  const gif = GIFEncoder()
  const total = frameCount(scene)
  for (let frame = 0; frame < total; frame += 1) {
    await checkpoint(frame, total, hooks)
    renderer.draw(surface.ctx, frame / scene.fps)
    const { data } = surface.ctx.getImageData(0, 0, width, height)
    const index = applyPalette(data, palette)
    const delay = gifDelayMs(frame, scene.fps)
    gif.writeFrame(index, width, height, frame === 0 ? { palette, delay, repeat: 0 } : { delay })
  }
  gif.finish()
  hooks.onProgress(1)
  return new Blob([gif.bytes()], { type: "image/gif" })
}

/** Messages between the page and the export worker. */
export type VideoWorkerRequest = { type: "start"; scene: VideoScene }
export type VideoWorkerResponse =
  | { type: "progress"; fraction: number }
  | { type: "done"; blob: Blob }
  | { type: "error"; message: string }
