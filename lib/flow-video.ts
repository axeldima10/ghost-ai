import { applyPalette, GIFEncoder, quantize } from "gifenc"
import { ArrayBufferTarget, Muxer } from "mp4-muxer"

import {
  packetProgress,
  REPLICATION_LAG,
  STEP_TRAVEL_MS,
  stepDurationMs,
  stepTravelMs,
  type StepMotion,
} from "@/lib/flow-timing"

/**
 * The animated export of a flow (spec 47), drawn frame by frame on a 2D
 * canvas (never captured from the page) and encoded in the browser: MP4
 * (H.264 through WebCodecs, muxed with `mp4-muxer`) or GIF (`gifenc`, one
 * palette per export). Nothing is uploaded.
 *
 * This module runs in a worker (`flow-video.worker.ts`, on an
 * `OffscreenCanvas`) or on the page in small batches. Everything that needs
 * the page (the diagram image, the captions in the app's fonts, the
 * connection paths) is prepared beforehand by `flow-video-capture.ts` and
 * handed over as a `VideoScene`.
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

export const VIDEO_SPEEDS = [1, 2] as const
export type VideoSpeed = (typeof VIDEO_SPEEDS)[number]

export const VIDEO_FPS: Record<VideoFormat, number> = { mp4: 30, gif: 15 }

/** Longest file, in seconds; a longer flow is cut and says so on its last frame. */
export const MAX_VIDEO_SECONDS: Record<VideoFormat, number> = { mp4: 60, gif: 20 }

export const TITLE_SECONDS = 1
export const FINAL_SECONDS = 1.5

/** Space around the flow's components in the frame, in output pixels. */
export const VIDEO_PADDING = 48

/** H.264 bit rate per frame height. Diagrams are flat and compress well. */
export function videoBitrate(height: number): number {
  return height >= 1080 ? 8_000_000 : 4_000_000
}

/** Where each part of the video sits in time, in seconds. */
export interface VideoTimeline {
  /** Start of each kept step. */
  starts: number[]
  /** End of each kept step. */
  ends: number[]
  /** Steps dropped to keep within the format's longest duration. */
  cut: number
  finalStart: number
  total: number
}

/**
 * The video's timeline: a 1 s title card, each step at the chosen speed,
 * then 1.5 s with the whole flow lit. Steps that would run past
 * `maxSeconds` are cut (at least one step is kept).
 */
/**
 * A GIF frame's delay. GIFs store delays in hundredths of a second, so 15 fps
 * alternates 60 and 70 ms frames; the running total stays on time.
 */
export function gifDelayMs(frame: number, fps: number): number {
  return (Math.round(((frame + 1) * 100) / fps) - Math.round((frame * 100) / fps)) * 10
}

export function videoTimeline(
  steps: readonly Pick<StepMotion, "twoWay">[],
  speed: number,
  maxSeconds: number,
): VideoTimeline {
  const starts: number[] = []
  const ends: number[] = []
  let time = TITLE_SECONDS
  for (const step of steps) {
    const end = time + stepDurationMs(step) / 1000 / speed
    if (starts.length > 0 && end + FINAL_SECONDS > maxSeconds) break
    starts.push(time)
    ends.push(end)
    time = end
  }
  return {
    starts,
    ends,
    cut: steps.length - starts.length,
    finalStart: time,
    total: time + FINAL_SECONDS,
  }
}

export interface VideoBox {
  x: number
  y: number
  width: number
  height: number
}

export interface VideoSceneStep extends StepMotion {
  source: string
  target: string
  /** Two packets for replication, a hollow one for async and stream. */
  packets: 1 | 2
  hollow: boolean
  /** The connection's drawn path as x, y pairs in frame pixels (its own direction). */
  path: Float32Array
  /** The caption card, drawn at the bottom of the frame (null when captions are off). */
  caption: ImageBitmap | null
}

/** Everything the frames are drawn from. */
export interface VideoScene {
  format: VideoFormat
  width: number
  height: number
  fps: number
  /** Playback speed (1× or 2×). */
  speed: number
  /** The H.264 codec string chosen on the page (MP4 only). */
  codec: string | null
  colors: { background: string; accent: string }
  /** The diagram at the output size, fitted to the flow's components. */
  base: ImageBitmap
  /** Each component of the flow, in frame pixels. */
  boxes: Record<string, VideoBox>
  /** The flow's entry component. */
  entryId: string
  /** The kept steps only. */
  steps: VideoSceneStep[]
  timeline: VideoTimeline
  /** Full-frame overlays: the title card and the last frame's card. */
  title: ImageBitmap
  final: ImageBitmap
  /** Where caption cards go (top-left corner, frame pixels). */
  captionOrigin: { x: number; y: number }
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Share of the frame hidden by the dim layer (everything not lit shows at 35 %). */
const DIM_ALPHA = 0.65
/** Components visited earlier: half-lit. */
const VISITED_ALPHA = 0.55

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
  const wanted = Math.min(Math.max(fraction, 0), 1) * total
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

/** Draws frames of a scene at any time. */
export class FlowFrameRenderer {
  private readonly lengths: Float32Array[]
  private readonly unit: number

  constructor(private readonly scene: VideoScene) {
    this.lengths = scene.steps.map((step) => pathLengths(step.path))
    this.unit = scene.width / 1280
  }

  /** Draws the frame at `seconds` from the start. */
  draw(ctx: Context2D, seconds: number) {
    const { scene } = this
    const { timeline } = scene
    ctx.save()
    ctx.globalAlpha = 1
    ctx.fillStyle = scene.colors.background
    ctx.fillRect(0, 0, scene.width, scene.height)
    ctx.drawImage(scene.base, 0, 0)
    this.dim(ctx)

    if (seconds < TITLE_SECONDS) {
      ctx.drawImage(scene.title, 0, 0)
    } else if (seconds >= timeline.finalStart) {
      for (const id of Object.keys(scene.boxes)) this.light(ctx, id, 1)
      scene.steps.forEach((step) => this.stroke(ctx, step, 0.8))
      ctx.drawImage(scene.final, 0, 0)
    } else {
      let index = timeline.starts.findIndex((start, i) => seconds >= start && seconds < timeline.ends[i])
      if (index < 0) index = scene.steps.length - 1
      this.drawStep(ctx, index, (seconds - timeline.starts[index]) * 1000 * scene.speed)
    }
    ctx.restore()
  }

  private drawStep(ctx: Context2D, index: number, ms: number) {
    const { scene } = this
    const step = scene.steps[index]
    const visited = new Set([scene.entryId])
    for (const earlier of scene.steps.slice(0, index)) {
      visited.add(earlier.source)
      visited.add(earlier.target)
    }
    visited.delete(step.source)
    visited.delete(step.target)
    for (const id of visited) this.light(ctx, id, VISITED_ALPHA)
    this.light(ctx, step.source, 1)
    this.light(ctx, step.target, 1)
    this.stroke(ctx, step, 1)
    this.packets(ctx, index, Math.min(ms, stepTravelMs(step)))
    if (step.caption) ctx.drawImage(step.caption, scene.captionOrigin.x, scene.captionOrigin.y)
  }

  private dim(ctx: Context2D) {
    ctx.globalAlpha = DIM_ALPHA
    ctx.fillStyle = this.scene.colors.background
    ctx.fillRect(0, 0, this.scene.width, this.scene.base.height)
    ctx.globalAlpha = 1
  }

  /** Copies a component's area of the diagram back over the dim layer. */
  private light(ctx: Context2D, id: string, alpha: number) {
    const box = this.scene.boxes[id]
    if (!box) return
    const x = Math.max(0, Math.floor(box.x))
    const y = Math.max(0, Math.floor(box.y))
    const width = Math.min(this.scene.width - x, Math.ceil(box.width) + 1)
    const height = Math.min(this.scene.base.height - y, Math.ceil(box.height) + 1)
    if (width <= 0 || height <= 0) return
    ctx.globalAlpha = alpha
    ctx.drawImage(this.scene.base, x, y, width, height, x, y, width, height)
    ctx.globalAlpha = 1
  }

  private stroke(ctx: Context2D, step: VideoSceneStep, alpha: number) {
    const { path } = step
    if (path.length < 4) return
    ctx.globalAlpha = alpha
    ctx.strokeStyle = this.scene.colors.accent
    ctx.lineWidth = 3 * this.unit
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.beginPath()
    ctx.moveTo(path[0], path[1])
    for (let index = 2; index < path.length; index += 2) ctx.lineTo(path[index], path[index + 1])
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  private packets(ctx: Context2D, index: number, ms: number) {
    const step = this.scene.steps[index]
    const lengths = this.lengths[index]
    if (step.path.length < 4) return
    const radius = 7 * this.unit
    for (let packet = 0; packet < step.packets; packet += 1) {
      const lag = packet * REPLICATION_LAG * STEP_TRAVEL_MS
      const point = pointAt(step.path, lengths, packetProgress(step, Math.max(ms - lag, 0)))
      ctx.save()
      ctx.shadowColor = this.scene.colors.accent
      ctx.shadowBlur = 12 * this.unit
      ctx.beginPath()
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
      if (step.hollow) {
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

/** Frames sampled to build the GIF's one palette. */
function paletteSampleTimes(scene: VideoScene): number[] {
  const { timeline } = scene
  const times = [TITLE_SECONDS / 2, timeline.finalStart + FINAL_SECONDS / 2]
  const picks = Math.min(timeline.starts.length, 6)
  for (let pick = 0; pick < picks; pick += 1) {
    const index = Math.floor((pick * timeline.starts.length) / picks)
    times.push(timeline.starts[index] + (STEP_TRAVEL_MS / 2000) / scene.speed)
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
