import { encodeGif, encodeMp4, type EncodeHooks, type FrameSource } from "@/lib/video/encode"
import { charactersOf, fontFamilies, loadVideoFonts, type VideoFontFace } from "@/lib/video/fonts"
import type { EncoderSettings, OutputSize } from "@/lib/video/formats"
import type { VideoLayout } from "@/lib/video/layout"
import { VideoRenderer, type Context2D } from "@/lib/video/render"
import type { VideoScene } from "@/lib/video/types"

/** Everything an export needs, as plain data: it can be sent to the worker. */
export interface VideoJob {
  scene: VideoScene
  layout: VideoLayout
  size: OutputSize
  fps: number
  /** Supported encoder settings, best first (MP4 only). */
  encoders: EncoderSettings[]
  fonts: VideoFontFace[]
  icons: [string, ImageBitmap][]
}

export type VideoWorkerResponse =
  | { type: "progress"; fraction: number }
  | { type: "done"; blob: Blob }
  | { type: "error"; message: string }

type CreateCanvas = (width: number, height: number) => OffscreenCanvas | HTMLCanvasElement

/** Draws and encodes a job, in the worker or on the page. */
export async function runVideoJob(job: VideoJob, createCanvas: CreateCanvas, hooks: EncodeHooks): Promise<Blob> {
  const { scene, layout, size, fps } = job
  await loadVideoFonts(job.fonts, charactersOf(scene), scene.theme)
  const canvas = createCanvas(size.width, size.height)
  const ctx = canvas.getContext("2d", {
    alpha: false,
    willReadFrequently: scene.format === "gif",
  }) as Context2D | null
  if (!ctx) throw new Error("No 2D context")
  const renderer = new VideoRenderer(
    scene,
    layout,
    { icons: new Map(job.icons), fonts: fontFamilies(scene.theme) },
    size,
    createCanvas,
  )
  const source: FrameSource = {
    width: size.width,
    height: size.height,
    fps,
    timeline: scene.timeline,
    draw: (target, seconds) => renderer.draw(target, seconds),
  }
  return scene.format === "mp4"
    ? encodeMp4(source, job.encoders, { canvas, ctx }, hooks)
    : encodeGif(source, { canvas, ctx }, hooks)
}
