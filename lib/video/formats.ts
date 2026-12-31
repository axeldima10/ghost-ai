/**
 * What a video can be exported as (spec 49): the presets with their frame,
 * sizes and safe areas, the platforms' length limits, and the encoder
 * settings of each size. Pure: read by the dialog, the worker and the checks.
 */

export const VIDEO_FORMATS = ["mp4", "gif"] as const
export type VideoFormat = (typeof VIDEO_FORMATS)[number]

/** Longest file, in seconds (spec 47c); past it, steps are cut and the end card says so. */
export const MAX_VIDEO_SECONDS: Record<VideoFormat, number> = { mp4: 180, gif: 60 }

/** Frame rates of an MP4 (30 makes a smaller file); a GIF always has 15. */
export const MP4_FRAME_RATES = [60, 30] as const
export type Mp4FrameRate = (typeof MP4_FRAME_RATES)[number]
export const GIF_FRAME_RATE = 15

export const VIDEO_SPEEDS = [0.5, 1, 1.5, 2] as const
export type VideoSpeed = (typeof VIDEO_SPEEDS)[number]

/** An output size in pixels. `id` is its short side. */
export interface OutputSize {
  id: string
  width: number
  height: number
}

export const VIDEO_PRESET_IDS = ["wide", "square", "portrait", "vertical"] as const
export type VideoPresetId = (typeof VIDEO_PRESET_IDS)[number]

/** Margins that keep text clear of what a platform draws over the video. */
export interface SafeArea {
  top: number
  right: number
  bottom: number
  left: number
}

export interface VideoPreset {
  id: VideoPresetId
  /** Shown as is ("16:9"). */
  ratio: string
  /** The frame in design units: 1 unit = 1/1080 of the short side. */
  frame: { width: number; height: number }
  /** In design units. */
  safe: SafeArea
  mp4: readonly OutputSize[]
  /** GIFs exist only where they stay a reasonable size. */
  gif: OutputSize | null
  /** The platforms the preset is for (`PLATFORM_LIMITS`). */
  platforms: readonly PlatformId[]
}

const size = (width: number, height: number): OutputSize => ({
  id: String(Math.min(width, height)),
  width,
  height,
})

export const VIDEO_PRESETS: Record<VideoPresetId, VideoPreset> = {
  wide: {
    id: "wide",
    ratio: "16:9",
    frame: { width: 1920, height: 1080 },
    safe: { top: 40, right: 54, bottom: 40, left: 54 },
    mp4: [size(1280, 720), size(1920, 1080), size(2560, 1440), size(3840, 2160)],
    gif: size(960, 540),
    platforms: ["youtube"],
  },
  square: {
    id: "square",
    ratio: "1:1",
    frame: { width: 1080, height: 1080 },
    safe: { top: 44, right: 48, bottom: 40, left: 48 },
    mp4: [size(1080, 1080), size(2160, 2160)],
    gif: size(720, 720),
    platforms: ["linkedin", "x"],
  },
  portrait: {
    id: "portrait",
    ratio: "4:5",
    frame: { width: 1080, height: 1350 },
    safe: { top: 48, right: 48, bottom: 44, left: 48 },
    mp4: [size(1080, 1350), size(2160, 2700)],
    gif: null,
    platforms: ["instagram"],
  },
  vertical: {
    id: "vertical",
    ratio: "9:16",
    frame: { width: 1080, height: 1920 },
    // 14% at the top, 20% at the bottom, 12% on the right (action buttons).
    safe: { top: 269, right: 130, bottom: 384, left: 48 },
    mp4: [size(1080, 1920), size(2160, 3840)],
    gif: null,
    platforms: ["instagram", "tiktok", "shorts"],
  },
}

export type PlatformId = "youtube" | "linkedin" | "x" | "instagram" | "tiktok" | "shorts"

/**
 * Longest video each platform takes from a regular account, in seconds.
 * Looked up on 2026-12-31. X and LinkedIn: their help centers
 * (help.x.com/using-x/premium-longer-videos,
 * linkedin.com/help/linkedin/answer/a548372). Shorts: YouTube Help's three
 * minutes, as reported by third parties. Instagram (3 min, past which Reels
 * reach fewer people) and TikTok (uploads) come from third-party guides that
 * disagree with each other: check them again before raising the MP4 cap.
 */
export const PLATFORM_LIMITS: Record<PlatformId, { name: string; seconds: number }> = {
  youtube: { name: "YouTube", seconds: 15 * 60 },
  linkedin: { name: "LinkedIn", seconds: 15 * 60 },
  x: { name: "X", seconds: 140 },
  instagram: { name: "Instagram", seconds: 180 },
  tiktok: { name: "TikTok", seconds: 60 * 60 },
  shorts: { name: "YouTube Shorts", seconds: 180 },
}

/** The preset's platforms that would cut or refuse a video this long. */
export function platformsTooShortFor(preset: VideoPreset, seconds: number): { name: string; seconds: number }[] {
  return preset.platforms.map((id) => PLATFORM_LIMITS[id]).filter((limit) => seconds > limit.seconds)
}

/** H.264 levels used here: largest frame and most macroblocks a second. */
const H264_LEVELS = [
  { hex: "2a", frame: 8_704, rate: 522_240 }, // 4.2
  { hex: "33", frame: 36_864, rate: 983_040 }, // 5.1
  { hex: "34", frame: 36_864, rate: 2_073_600 }, // 5.2
] as const

/** The lowest level (4.2, 5.1 or 5.2) that holds a size at a frame rate. */
export function h264Level(output: Pick<OutputSize, "width" | "height">, fps: number): string {
  const blocks = Math.ceil(output.width / 16) * Math.ceil(output.height / 16)
  const level = H264_LEVELS.find((item) => blocks <= item.frame && blocks * fps <= item.rate)
  if (!level) throw new Error(`No H.264 level for ${output.width} × ${output.height} at ${fps} fps`)
  return level.hex
}

/** Bits a second: 12 Mb/s at 1080p60, 20 at 1440p60, 40 at 2160p60; 30 fps takes 60% of it. */
export function videoBitrate(output: Pick<OutputSize, "width" | "height">, fps: number): number {
  const side = Math.min(output.width, output.height)
  const full = side >= 2160 ? 40_000_000 : side >= 1440 ? 20_000_000 : side >= 1080 ? 12_000_000 : 7_000_000
  return fps > 30 ? full : full * 0.6
}

export interface EncoderSettings {
  codec: string
  width: number
  height: number
  bitrate: number
  framerate: number
  hardwareAcceleration: "prefer-hardware" | "prefer-software"
}

/**
 * The encoder settings to try for a size, best first: the High, Main then
 * Baseline profile, on the graphics card, then the same in software.
 */
export function encoderCandidates(output: OutputSize, fps: number): EncoderSettings[] {
  const level = h264Level(output, fps)
  return (["prefer-hardware", "prefer-software"] as const).flatMap((hardwareAcceleration) =>
    ["6400", "4d00", "4200"].map((profile) => ({
      codec: `avc1.${profile}${level}`,
      width: output.width,
      height: output.height,
      bitrate: videoBitrate(output, fps),
      framerate: fps,
      hardwareAcceleration,
    })),
  )
}

/**
 * The size to use for a wanted one: itself when supported, else the largest
 * supported one below it, else the largest supported. Null when none is.
 */
export function supportedSize(
  sizes: readonly OutputSize[],
  wantedId: string,
  isSupported: (option: OutputSize) => boolean,
): OutputSize | null {
  const at = Math.max(sizes.findIndex((option) => option.id === wantedId), 0)
  return (
    sizes.slice(0, at + 1).reverse().find(isSupported) ?? [...sizes].reverse().find(isSupported) ?? null
  )
}

/**
 * Rough time to make a video, in seconds: drawing and encoding every frame.
 * Measured on a laptop with integrated graphics (2026-12-31): 37–48 ms a frame
 * in 1080p60, 137 ms in 2160p60, nearly all of it encoding. A graphics card
 * does better; the time left shown while exporting is the real one.
 */
export function estimatedExportSeconds(
  output: Pick<OutputSize, "width" | "height">,
  fps: number,
  seconds: number,
  format: VideoFormat,
): number {
  const share = (output.width * output.height) / (3840 * 2160)
  const perFrame = format === "gif" ? 1200 * share : 5 + 130 * share
  return (seconds * fps * perFrame) / 1000
}

/** Past this length the dialog warns about memory in 4K: about 2 GB for two minutes, measured. */
export const HEAVY_4K_SECONDS = 120

export function isHeavyExport(output: OutputSize, seconds: number): boolean {
  return Math.min(output.width, output.height) >= 2160 && seconds > HEAVY_4K_SECONDS
}

/**
 * A GIF frame's delay. GIFs store delays in hundredths of a second, so 15 fps
 * alternates 60 and 70 ms frames; the running total stays on time.
 */
export function gifDelayMs(frame: number, fps: number): number {
  return (Math.round(((frame + 1) * 100) / fps) - Math.round((frame * 100) / fps)) * 10
}

/** "2:05", as players show it. */
export function formatVideoTime(seconds: number): string {
  const whole = Math.floor(seconds + 1e-6)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}
