import { toCanvas } from "html-to-image"

import { flowSlug } from "@/lib/canvas-flows"
import {
  encodeFlowVideo,
  MAX_VIDEO_SECONDS,
  VIDEO_FPS,
  videoBitrate,
  VideoCancelledError,
  type VideoBox,
  type VideoCamera,
  type VideoFormat,
  type VideoLayer,
  type VideoOverlay,
  type VideoScene,
  type VideoSceneStep,
  type VideoSize,
  type VideoWorkerRequest,
  type VideoWorkerResponse,
} from "@/lib/flow-video"
import { toProjectSlug } from "@/lib/project-slug"
import { storyTimeline, type Story } from "@/lib/story"
import {
  backdropBitmap,
  captionCard,
  chapterChips,
  endCard,
  footerText,
  interludeCard,
  LESSON_PANEL,
  lessonPanel,
  metricTiles,
  OverlayStudio,
  roleCallout,
  titleCard,
  withAlpha,
  type CaptionTexts,
  type EndTexts,
  type LessonPanelTexts,
  type MetricTexts,
  type OverlayColors,
  type RoleTexts,
  type TitleTexts,
} from "@/lib/story-overlays"

/**
 * The page side of the animated export (specs 47, 47c): what needs the page
 * is prepared here once (the backdrop; the diagram in the chosen theme as
 * transparent layers, through the spec 43 export pipeline; the overlays,
 * rendered from HTML in the app's fonts; the connection paths read from the
 * rendered edges), then the frames are drawn and encoded in a worker when
 * the browser allows, otherwise here in small batches. Nothing is uploaded.
 */

export type VideoTheme = "light" | "dark"

/** Largest side of an exported canvas (spec 43's cap). */
const MAX_CANVAS_SIDE = 8192

/** Classes and attributes of play mode, left out of the diagram image. */
const PLAY_CLASSES = ["play-dim", "play-visited", "play-lit", "play-hidden", "play-fresh", "play-fresh-again"]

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

/** What the canvas gives the export: its viewport, element boxes and edge paths. */
export interface FlowCaptureSource {
  /** The live `.react-flow__viewport`. */
  viewport: HTMLElement
  /** Each element's box but zones (components, notes…), in flow coordinates. */
  boxes: ReadonlyMap<string, VideoBox>
  /** The rendered path of each connection, by edge ID. */
  paths: ReadonlyMap<string, SVGPathElement>
  /** Each zone's box (flow coordinates) and the elements inside it, at any depth. */
  zones: ReadonlyMap<string, { box: VideoBox; members: string[] }>
}

/** A role callout above a component reached for the first time (spec 47b). */
export interface StepRole extends RoleTexts {
  id: string
}

/** The texts of one step of the video. */
export type StepTexts =
  | { kind: "hop"; caption: CaptionTexts | null; roles: StepRole[] }
  | { kind: "lesson"; panel: LessonPanelTexts; metrics: MetricTexts[] }

/** Every text of a video, ready to show (spec 47c). */
export interface StoryVideoTexts {
  title: (minutes: number) => TitleTexts
  /** Top left of the steps: the project, or "Lesson · name". */
  header: string
  /** The brand shown on the title and end cards. */
  brand: string
  /** The chapter chips ("01 · Bob shortens a link"); none for one chapter. */
  chapters: string[]
  /** The card between chapters. */
  interlude: (chapter: number) => { kicker: string; name: string }
  /** One per step of the story. */
  steps: StepTexts[]
  end: (cut: number) => EndTexts
}

export interface VideoRequest {
  story: Story
  format: VideoFormat
  size: VideoSize
  theme: VideoTheme
  speed: number
  texts: StoryVideoTexts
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

/** Resolves the theme's tokens to values a 2D canvas and inline styles understand. */
function themeColors(host: HTMLElement, theme: VideoTheme): OverlayColors & { edge: string } {
  const probe = document.createElement("span")
  host.appendChild(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  }
  const colors = {
    dark: theme === "dark",
    background: read("--bg-base"),
    elevated: read("--bg-elevated"),
    border: read("--border-subtle"),
    primary: read("--text-primary"),
    secondary: read("--text-secondary"),
    muted: read("--text-muted"),
    accent: read("--accent-primary"),
    accentInk: read("--accent-ink"),
    success: read("--state-success"),
    warning: read("--state-warning"),
    error: read("--state-error"),
    edge: read("--canvas-edge"),
  }
  probe.remove()
  return colors
}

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

/** Space around the diagram inside its area, in frame units. */
const DIAGRAM_PADDING = 28

/** Fits the boxes into `area` (frame pixels), with `top` more room above. */
function fitInto(boxes: VideoBox[], area: VideoBox, padding: number, top: number): Fit {
  const left = Math.min(...boxes.map((box) => box.x))
  const upper = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  const height = area.height - top
  const scale = Math.min(
    (area.width - padding * 2) / Math.max(right - left, 1),
    (height - padding * 2) / Math.max(bottom - upper, 1),
    1.6,
  )
  return {
    scale,
    x: area.x + (area.width - (right - left) * scale) / 2 - left * scale,
    y: area.y + top + (height - (bottom - upper) * scale) / 2 - upper * scale,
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

/**
 * The app's fonts, with system fonts after them: a font the page has only
 * as a `local()` fallback cannot be embedded in the rendered overlays.
 */
function appFonts() {
  const sans = getComputedStyle(document.body).fontFamily
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim()
  return {
    sans: [sans, "ui-sans-serif", "system-ui", '"Segoe UI"', "Roboto", "Arial", "sans-serif"].filter(Boolean).join(", "),
    mono: [mono, "ui-monospace", '"Cascadia Code"', "Consolas", "Menlo", "monospace"].filter(Boolean).join(", "),
  }
}

/** Where things go in a 1280 × 720 frame (spec 47c). */
const FRAME = { width: 1280, height: 720 }
const CAPTION = { x: 60, width: 1160, bottom: 52 }
const PROGRESS = { x: 60, y: 688, width: 1160, height: 4, gap: 4 }
/** Room kept above the diagram for the role callouts. */
const ROLE_ROOM = 70
const ROLE_WIDTH = 340
/** The camera zooms in up to this much; the layers are rendered this much larger. */
const MAX_ZOOM = 2.2
const LAYER_SCALE = 2
/** The role callouts wait for the camera to settle. */
const ROLE_DELAY_SECONDS = 0.6

/** The diagram's area, in frame units. */
function diagramArea(story: Story, caption: boolean): VideoBox {
  if (story.kind === "lesson") return { x: 20, y: 150, width: 780, height: 545 }
  return caption ? { x: 40, y: 70, width: 1200, height: 466 } : { x: 40, y: 70, width: 1200, height: 600 }
}

function boundsOf(boxes: VideoBox[]): VideoBox {
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The camera that frames `boxes` inside `view` (frame pixels), zoomed in at most `MAX_ZOOM`. */
function cameraOn(boxes: VideoBox[], view: VideoBox, padding: number): VideoCamera {
  if (boxes.length === 0) return { scale: 1, x: 0, y: 0 }
  const bounds = boundsOf(boxes)
  const scale = Math.min(
    Math.max(
      Math.min((view.width - padding * 2) / Math.max(bounds.width, 1), (view.height - padding * 2) / Math.max(bounds.height, 1)),
      1,
    ),
    MAX_ZOOM,
  )
  return {
    scale,
    x: view.x + view.width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: view.y + view.height / 2 - (bounds.y + bounds.height / 2) * scale,
  }
}

function onCamera(box: VideoBox, camera: VideoCamera): VideoBox {
  return {
    x: box.x * camera.scale + camera.x,
    y: box.y * camera.scale + camera.y,
    width: box.width * camera.scale,
    height: box.height * camera.scale,
  }
}

/** A layer cropped to `box` (frame pixels), from a canvas rendered `LAYER_SCALE` times larger. */
async function cropLayer(canvas: HTMLCanvasElement, box: VideoBox, frame: VideoBox): Promise<VideoLayer> {
  const left = Math.max(Math.floor(box.x), 0)
  const top = Math.max(Math.floor(box.y), 0)
  const right = Math.min(Math.ceil(box.x + box.width), frame.width)
  const bottom = Math.min(Math.ceil(box.y + box.height), frame.height)
  const cropped = { x: left, y: top, width: Math.max(right - left, 1), height: Math.max(bottom - top, 1) }
  const bitmap = await createImageBitmap(
    canvas,
    cropped.x * LAYER_SCALE,
    cropped.y * LAYER_SCALE,
    cropped.width * LAYER_SCALE,
    cropped.height * LAYER_SCALE,
  )
  return { box: cropped, bitmap }
}

/**
 * Everything the frames are drawn from: the backdrop, the diagram layers
 * fitted to the story's elements, the boxes and paths in frame pixels, and
 * the overlays of each part (title, steps, interludes, end).
 */
export async function buildVideoScene(
  source: FlowCaptureSource,
  request: VideoRequest,
  codec: string | null,
): Promise<VideoScene> {
  const { story, size, format, texts } = request
  if (size.width > MAX_CANVAS_SIDE || size.height > MAX_CANVAS_SIDE) {
    throw new Error("Video size over the canvas limit")
  }
  const unit = size.width / FRAME.width
  const timeline = storyTimeline(story, request.speed, MAX_VIDEO_SECONDS[format])
  const kept = story.steps.slice(0, timeline.steps.length)
  const last = kept.at(-1)
  if (!last) throw new Error("Nothing to export")
  const hasCaption = kept.some((_, index) => {
    const step = texts.steps[index]
    return step?.kind === "hop" && step.caption !== null
  })
  const area = diagramArea(story, hasCaption)
  const areaPx = { x: area.x * unit, y: area.y * unit, width: area.width * unit, height: area.height * unit }

  // Every element the video shows, at its end.
  const shown = new Set(last.shown)
  const nodeIds = [...shown].filter((id) => source.boxes.has(id))
  const zoneIds = [...shown].filter((id) => source.zones.has(id))
  const edgeIds = [...shown].filter((id) => source.paths.has(id))
  const fitBoxes = [
    ...nodeIds.map((id) => source.boxes.get(id)!),
    ...zoneIds.map((id) => source.zones.get(id)!.box),
  ]
  if (fitBoxes.length === 0) throw new Error("The story's elements are not on the canvas")
  const roomAbove = story.kind === "lesson" ? 0 : ROLE_ROOM * unit
  const fit = fitInto(fitBoxes, areaPx, DIAGRAM_PADDING * unit, roomAbove)

  const { host, copy } = themedCopy(source.viewport, request.theme, size.width, size.height)
  const colors = themeColors(host, request.theme)
  const studio = new OverlayStudio(colors, appFonts(), unit)
  try {
    await document.fonts.ready
    await nextFrame()
    await nextFrame()
    await Promise.all([
      document.fonts.load(`600 22px ${studio.fonts.sans}`),
      document.fonts.load(`400 14px ${studio.fonts.mono}`),
    ]).catch(() => undefined)

    const layerOptions = {
      width: size.width,
      height: size.height,
      canvasWidth: size.width,
      canvasHeight: size.height,
      pixelRatio: LAYER_SCALE,
      skipAutoScale: true,
      filter: isExported,
      style: {
        width: `${size.width}px`,
        height: `${size.height}px`,
        transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})`,
      },
    }
    // Transparent layers (spec 47c): the elements, then each zone alone, so
    // a zone appears without its other members. Connections are drawn by
    // the frames; their labels never are.
    const showOnly = (keep: (id: string) => boolean) => {
      copy.querySelectorAll<HTMLElement>(".react-flow__node").forEach((element) => {
        element.style.visibility = keep(element.getAttribute("data-id") ?? "") ? "" : "hidden"
      })
    }
    copy
      .querySelectorAll<HTMLElement>(".react-flow__edges, .react-flow__edge, .react-flow__edgelabel-renderer")
      .forEach((element) => {
        element.style.visibility = "hidden"
      })
    const frameBox = { x: 0, y: 0, width: size.width, height: size.height }
    const boxes: Record<string, VideoBox> = {}
    for (const id of nodeIds) boxes[id] = fitBox(source.boxes.get(id)!, fit, 6 * unit)
    const zoneBoxes = new Map(zoneIds.map((id) => [id, fitBox(source.zones.get(id)!.box, fit, 2 * unit)]))
    const diagramBounds = boundsOf([...Object.values(boxes), ...zoneBoxes.values()])
    const nodeSet = new Set(nodeIds)
    showOnly((id) => nodeSet.has(id))
    const base = await cropLayer(await toCanvas(copy, layerOptions), diagramBounds, frameBox)
    const zones: VideoScene["zones"] = []
    const outerFirst = [...zoneIds].sort((a, b) => {
      const boxA = source.zones.get(a)!.box
      const boxB = source.zones.get(b)!.box
      return boxB.width * boxB.height - boxA.width * boxA.height
    })
    for (const id of outerFirst) {
      showOnly((other) => other === id)
      const box = zoneBoxes.get(id)!
      zones.push({ id, box, layer: await cropLayer(await toCanvas(copy, layerOptions), box, frameBox) })
    }

    // Each step's camera frames what is shown so far (never zoomed out past the whole diagram).
    const view = { x: areaPx.x, y: areaPx.y + roomAbove, width: areaPx.width, height: areaPx.height - roomAbove }
    const cameras = kept.map((step) =>
      cameraOn(step.shown.flatMap((id) => (boxes[id] ? [boxes[id]] : [])), view, DIAGRAM_PADDING * unit),
    )
    const paths: Record<string, Float32Array> = {}
    for (const id of edgeIds) paths[id] = samplePath(source.paths.get(id)!, fit)

    // Overlays, rendered once each (the same key reuses its bitmap).
    const rendered = new Map<string, VideoOverlay>()
    async function place(key: string, piece: () => HTMLElement, at: (size: { width: number; height: number }) => { x: number; y: number }, width?: number) {
      const cached = rendered.get(key)
      if (cached) return cached
      const result = await studio.render(piece(), width)
      const { x, y } = at(result)
      const overlay = { key, bitmap: result.bitmap, x: (x - result.pad) * unit, y: (y - result.pad) * unit }
      rendered.set(key, overlay)
      return overlay
    }
    const brand = (text: string) => place(`brand:${text}`, () => studio.brand(text), () => ({ x: 36, y: 28 }))
    const chips = (chapter: number) =>
      texts.chapters.length > 1
        ? [
            place(
              `chips:${chapter}`,
              () => chapterChips(studio, texts.chapters, chapter),
              (box) => ({ x: FRAME.width - 36 - box.width, y: 24 }),
            ),
          ]
        : []

    /** Role callouts above their components, inside the frame and apart from each other. */
    async function roleOverlays(index: number, roles: StepRole[]) {
      const placed: VideoOverlay[] = []
      const taken: VideoBox[] = []
      for (const role of roles) {
        if (!boxes[role.id]) continue
        const box = onCamera(boxes[role.id], cameras[index])
        const target = { x: box.x / unit, y: box.y / unit, width: box.width / unit, height: box.height / unit }
        const { height } = studio.measure(roleCallout(studio, role, null), ROLE_WIDTH)
        const center = target.x + target.width / 2
        let x = Math.min(Math.max(center - ROLE_WIDTH / 2, 16), FRAME.width - 16 - ROLE_WIDTH)
        let below = target.y - height - 14 < 70
        let y = below ? target.y + target.height + 14 : target.y - height - 14
        for (const other of taken) {
          const overlaps = x < other.x + other.width && other.x < x + ROLE_WIDTH && y < other.y + other.height && other.y < y + height
          if (!overlaps) continue
          const right = other.x + other.width + 12
          const left = other.x - 12 - ROLE_WIDTH
          if (right + ROLE_WIDTH <= FRAME.width - 16) x = right
          else if (left >= 16) x = left
          else {
            below = !below
            y = below ? target.y + target.height + 14 : target.y - height - 14
          }
        }
        taken.push({ x, y, width: ROLE_WIDTH, height })
        const pointer = { side: below ? ("top" as const) : ("bottom" as const), x: Math.min(Math.max(center - x, 24), ROLE_WIDTH - 24) }
        const overlay = await place(`role:${index}:${role.id}`, () => roleCallout(studio, role, pointer), () => ({ x, y }), ROLE_WIDTH)
        placed.push({ ...overlay, delay: ROLE_DELAY_SECONDS })
      }
      return placed
    }

    const steps: VideoSceneStep[] = []
    for (const [index, step] of kept.entries()) {
      const text = texts.steps[index]
      const overlays: Promise<VideoOverlay>[] = [brand(texts.header), ...chips(step.chapter)]
      let roles: VideoOverlay[] = []
      if (text?.kind === "hop") {
        roles = await roleOverlays(index, text.roles)
        if (text.caption) {
          const caption = text.caption
          overlays.push(
            place(
              `caption:${index}`,
              () => captionCard(studio, caption),
              (box) => ({ x: CAPTION.x, y: FRAME.height - CAPTION.bottom - box.height }),
              CAPTION.width,
            ),
          )
        }
      } else if (text?.kind === "lesson") {
        const metrics = text.metrics
        if (metrics.length > 0) {
          overlays.push(place(`metrics:${JSON.stringify(metrics)}`, () => metricTiles(studio, metrics), () => ({ x: 36, y: 70 })))
        }
        overlays.push(
          place(`panel:${index}`, () => lessonPanel(studio, text.panel), () => ({ x: LESSON_PANEL.x, y: LESSON_PANEL.y }), LESSON_PANEL.width),
        )
      }
      steps.push({ ...step, camera: cameras[index], overlays: [...(await Promise.all(overlays)), ...roles] })
    }

    const minutes = Math.max(1, Math.round(timeline.total / 60))
    const titleTexts = texts.title(minutes)
    const titlePieces = titleCard(studio, titleTexts)
    const title = [
      await brand(texts.brand),
      await place("title:main", () => titlePieces[0], () => ({ x: 96, y: 170 })),
      ...(titlePieces[1] ? [await place("title:card", () => titlePieces[1], () => ({ x: FRAME.width - 96 - 380, y: 190 }))] : []),
      await place("title:footer", () => footerText(studio, titleTexts.footer), (box) => ({ x: 96, y: FRAME.height - 56 - box.height })),
    ]

    const interludes: VideoOverlay[][] = []
    for (const interlude of timeline.interludes) {
      const { kicker, name } = texts.interlude(interlude.chapter)
      interludes.push([
        await brand(texts.header),
        ...(await Promise.all(chips(interlude.chapter))),
        await place(`interlude:${interlude.chapter}`, () => interludeCard(studio, kicker, name), (box) => ({
          x: (FRAME.width - box.width) / 2,
          y: (FRAME.height - box.height) / 2,
        })),
      ])
    }

    const endTexts = texts.end(timeline.cut)
    const end = [
      await brand(endTexts.brand),
      await place("end:main", () => endCard(studio, endTexts), () => ({ x: 96, y: 150 })),
      await place("end:footer", () => footerText(studio, endTexts.footer), (box) => ({ x: 96, y: FRAME.height - 56 - box.height })),
    ]
    // The end card shows the whole diagram on the right.
    const endFrom = {
      x: diagramBounds.x - 12 * unit,
      y: diagramBounds.y - 12 * unit,
      width: diagramBounds.width + 24 * unit,
      height: diagramBounds.height + 24 * unit,
    }
    const endScale = Math.min((600 * unit) / endFrom.width, (480 * unit) / endFrom.height, 1.6)
    const endTo = {
      width: endFrom.width * endScale,
      height: endFrom.height * endScale,
      x: (FRAME.width - 40) * unit - endFrom.width * endScale,
      y: 360 * unit - (endFrom.height * endScale) / 2,
    }

    return {
      kind: story.kind,
      format,
      width: size.width,
      height: size.height,
      fps: VIDEO_FPS[format],
      speed: request.speed,
      codec,
      colors: {
        background: colors.background,
        accent: colors.accent,
        edge: colors.edge,
        track: withAlpha(colors.primary, colors.dark ? 0.1 : 0.12),
        veil: colors.background,
      },
      backdrop: await backdropBitmap(size.width, size.height, colors, format === "gif"),
      base,
      layerScale: LAYER_SCALE,
      boxes,
      zones,
      paths,
      steps,
      timeline,
      progress:
        story.kind === "lesson"
          ? {
              x: (LESSON_PANEL.x + LESSON_PANEL.padding) * unit,
              y: (LESSON_PANEL.y + LESSON_PANEL.height - 28) * unit,
              width: (LESSON_PANEL.width - LESSON_PANEL.padding * 2) * unit,
              height: 4 * unit,
              gap: 6 * unit,
            }
          : {
              x: PROGRESS.x * unit,
              y: PROGRESS.y * unit,
              width: PROGRESS.width * unit,
              height: PROGRESS.height * unit,
              gap: PROGRESS.gap * unit,
            },
      title,
      interludes,
      end,
      endDiagram: { from: endFrom, to: endTo },
      clip:
        story.kind === "lesson"
          ? { x: 0, y: (area.y - 10) * unit, width: (LESSON_PANEL.x - 12) * unit, height: (FRAME.height - area.y + 10) * unit }
          : { x: 0, y: 60 * unit, width: size.width, height: areaPx.y + areaPx.height + 6 * unit - 60 * unit },
    }
  } finally {
    studio.dispose()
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
