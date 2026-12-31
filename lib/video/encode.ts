import { applyPalette, GIFEncoder, quantize } from "gifenc"
import { Muxer, StreamTarget } from "mp4-muxer"

import type { StoryTimeline } from "@/lib/story"
import { gifDelayMs, type EncoderSettings } from "@/lib/video/formats"
import type { Context2D } from "@/lib/video/render"

/**
 * Encodes frames into a file as they are drawn (spec 49): MP4 (H.264 through
 * WebCodecs, muxed with `mp4-muxer`) or GIF (`gifenc`, one palette). Frames
 * are never kept. Runs in the export worker, or on the page in batches.
 */

/** What is encoded: how to draw each frame, and how many there are. */
export interface FrameSource {
  width: number
  height: number
  fps: number
  timeline: StoryTimeline
  draw: (ctx: Context2D, seconds: number) => void
}

export interface EncodeHooks {
  /** Share of the frames done, 0 to 1. */
  onProgress: (fraction: number) => void
  /** Checked between frames: stops the export. */
  isCancelled: () => boolean
  /** Called every few frames on the page, to let it breathe. */
  breathe?: () => Promise<void>
}

export interface FrameSurface {
  canvas: OffscreenCanvas | HTMLCanvasElement
  ctx: Context2D
}

export class VideoCancelledError extends Error {
  constructor() {
    super("Video export cancelled")
    this.name = "VideoCancelledError"
  }
}

/** Frames between progress reports and pauses. */
const BATCH = 4
/** Frames waiting in the encoder before drawing waits for it. */
const MAX_QUEUE = 8
const KEYFRAME_SECONDS = 2

export function frameCount({ timeline, fps }: Pick<FrameSource, "timeline" | "fps">): number {
  return Math.max(1, Math.round(timeline.total * fps))
}

async function checkpoint(frame: number, total: number, hooks: EncodeHooks) {
  if (hooks.isCancelled()) throw new VideoCancelledError()
  if (frame % BATCH !== 0) return
  hooks.onProgress(frame / total)
  await hooks.breathe?.()
  if (hooks.isCancelled()) throw new VideoCancelledError()
}

/**
 * The file while it is written. Its start holds the index, written last (so
 * the video plays before it is fully loaded), and stays in memory; every
 * later part becomes a `Blob` at once, which the browser can keep on disk.
 */
export class FileParts {
  private readonly head: Uint8Array<ArrayBuffer>
  private headLength = 0
  private readonly tail: Blob[] = []
  private length = 0

  constructor(readonly partSize = 2 ** 24) {
    this.head = new Uint8Array(partSize)
  }

  write(data: Uint8Array, position: number) {
    if (position < this.partSize) {
      if (position + data.length > this.partSize) throw new Error("A part crosses the head")
      this.head.set(data, position)
      this.headLength = Math.max(this.headLength, position + data.length)
      return
    }
    if (position !== this.partSize + this.length) throw new Error("Parts out of order")
    // Copied: the muxer reuses its buffers.
    this.tail.push(new Blob([data.slice()]))
    this.length += data.length
  }

  blob(type: string): Blob {
    return new Blob([this.head.subarray(0, this.headLength), ...this.tail], { type })
  }
}

/**
 * An MP4 of the frames. `options` are the encoder settings the browser says
 * it supports, best first. When one fails, the next one starts over; when a
 * hardware encoder fails part way (it happens on a busy computer), the next
 * one is a software encoder, which does not depend on it.
 */
export async function encodeMp4(
  source: FrameSource,
  options: readonly EncoderSettings[],
  surface: FrameSurface,
  hooks: EncodeHooks,
): Promise<Blob> {
  let failure: unknown = new Error("H.264 encoding unavailable")
  let needsSoftware = false
  for (const settings of options) {
    const isHardware = settings.hardwareAcceleration === "prefer-hardware"
    if (needsSoftware && isHardware) continue
    const attempt = { chunks: 0 }
    try {
      return await encodeWith(source, settings, surface, hooks, attempt)
    } catch (error) {
      if (error instanceof VideoCancelledError) throw error
      if (attempt.chunks > 0) {
        if (!isHardware) throw error
        needsSoftware = true
      }
      failure = error
    }
  }
  throw failure
}

async function encodeWith(
  source: FrameSource,
  settings: EncoderSettings,
  surface: FrameSurface,
  hooks: EncodeHooks,
  attempt: { chunks: number },
): Promise<Blob> {
  const total = frameCount(source)
  const parts = new FileParts()
  const muxer = new Muxer({
    target: new StreamTarget({
      onData: (data, position) => parts.write(data, position),
      chunked: true,
      chunkSize: parts.partSize,
    }),
    video: { codec: "avc", width: source.width, height: source.height, frameRate: source.fps },
    fastStart: { expectedVideoChunks: total },
  })
  let failure: unknown = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        attempt.chunks += 1
        muxer.addVideoChunk(chunk, meta)
      } catch (error) {
        failure ??= error
      }
    },
    error: (error) => {
      failure ??= error
    },
  })
  try {
    encoder.configure(settings)
    for (let frame = 0; frame < total; frame += 1) {
      await checkpoint(frame, total, hooks)
      if (failure) throw failure
      source.draw(surface.ctx, frame / source.fps)
      const timestamp = Math.round((frame * 1_000_000) / source.fps)
      const videoFrame = new VideoFrame(surface.canvas, {
        timestamp,
        duration: Math.round(((frame + 1) * 1_000_000) / source.fps) - timestamp,
      })
      encoder.encode(videoFrame, { keyFrame: frame % (source.fps * KEYFRAME_SECONDS) === 0 })
      videoFrame.close()
      while (encoder.encodeQueueSize > MAX_QUEUE && !failure) await dequeued(encoder)
    }
    if (failure) throw failure
    await encoder.flush()
    if (failure) throw failure
  } finally {
    if (encoder.state !== "closed") encoder.close()
  }
  muxer.finalize()
  hooks.onProgress(1)
  return parts.blob("video/mp4")
}

/** Waits for the encoder to take a frame; a failed encoder never does, hence the limit. */
function dequeued(encoder: VideoEncoder): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      encoder.removeEventListener("dequeue", done)
      resolve()
    }
    const timer = setTimeout(done, 250)
    encoder.addEventListener("dequeue", done)
  })
}

/** Frames sampled to build the GIF's one palette: the cards and a few steps. */
function paletteTimes(timeline: StoryTimeline): number[] {
  const middle = (span: { start: number; end: number }) => (span.start + span.end) / 2
  const picks = Math.min(timeline.steps.length, 6)
  return [
    middle(timeline.title),
    middle(timeline.end),
    ...timeline.interludes.map(middle),
    ...Array.from({ length: picks }, (_, pick) => middle(timeline.steps[Math.floor((pick * timeline.steps.length) / picks)])),
  ]
}

export async function encodeGif(source: FrameSource, { ctx }: FrameSurface, hooks: EncodeHooks): Promise<Blob> {
  const { width, height, fps } = source
  const times = paletteTimes(source.timeline)
  const pixels = width * height
  const sample = new Uint8Array(Math.ceil(pixels / 4) * 4 * times.length)
  let offset = 0
  for (const time of times) {
    source.draw(ctx, time)
    const { data } = ctx.getImageData(0, 0, width, height)
    for (let pixel = 0; pixel < pixels; pixel += 4) {
      sample.set(data.subarray(pixel * 4, pixel * 4 + 4), offset)
      offset += 4
    }
    await hooks.breathe?.()
  }
  const palette = quantize(sample.subarray(0, offset), 256)
  const gif = GIFEncoder()
  const total = frameCount(source)
  for (let frame = 0; frame < total; frame += 1) {
    await checkpoint(frame, total, hooks)
    source.draw(ctx, frame / fps)
    const { data } = ctx.getImageData(0, 0, width, height)
    const delay = gifDelayMs(frame, fps)
    gif.writeFrame(applyPalette(data, palette), width, height, frame === 0 ? { palette, delay, repeat: 0 } : { delay })
  }
  gif.finish()
  hooks.onProgress(1)
  return new Blob([gif.bytes()], { type: "image/gif" })
}
