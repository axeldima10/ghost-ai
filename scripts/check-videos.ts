/**
 * Offline checks of the vector videos (spec 49), run by `npm run canvas:check`
 * after the canvas ones: for every template, its story and its lesson, in
 * English and French, in every format:
 *
 * - the scene holds every component, connection and zone of the story, and
 *   the protocol pills keep clear of the cards (spec 38a's places);
 * - no text leaves the safe area or its own card, nothing is cut, and the
 *   caption and the lesson sheet are inside the frame;
 * - the camera keeps the active part inside the frame, never moves in the
 *   first 200 ms of a step, and moves for 600–900 ms;
 * - the same time gives the same draw list, whatever was drawn before;
 * - the encoder settings of each size, and the size used when one is refused.
 *
 * Text is measured in the app's fonts: Geist and Geist Mono as shipped with
 * Next.js, Excalifont from `app/fonts`.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

import { createTranslator } from "next-intl"

import type { RawTranslate } from "@/hooks/use-flow-names"
import { videoStoriesOf, type VideoSource } from "@/hooks/use-video-stories"
import { edgeProtocolName } from "@/lib/edge-protocols"
import { STEP_TRAVEL_MS } from "@/lib/flow-timing"
import { findLessons, playableFlows } from "@/lib/lessons"
import { CANVAS_TEMPLATES, instantiateTemplate, localizeTemplate } from "@/lib/starter-templates"
import { encodeMp4, FileParts, frameCount, VideoCancelledError } from "@/lib/video/encode"
import {
  encoderCandidates,
  estimatedExportSeconds,
  formatVideoTime,
  gifDelayMs,
  h264Level,
  isHeavyExport,
  MP4_FRAME_RATES,
  platformsTooShortFor,
  supportedSize,
  VIDEO_PRESET_IDS,
  VIDEO_PRESETS,
  VIDEO_SPEEDS,
  videoBitrate,
  type VideoPresetId,
} from "@/lib/video/formats"
import { countText, countUpTo, wrapText, type DrawItem, type Measure } from "@/lib/video/drawing"
import { charactersOf, rangeHolds } from "@/lib/video/fonts"
import { activeBounds, appearingIn, hopBounds, layoutVideo, onScreen, type Overlay, type VideoLayout } from "@/lib/video/layout"
import { cameraAt, cameraMoveMs, TOUR_INTRO_MS, tourCamera, VideoRenderer, type Context2D } from "@/lib/video/render"
import { buildScene, unionOf } from "@/lib/video/scene"
import { VIDEO_THEMES, type Box, type VideoColors, type VideoScene, type VideoTheme } from "@/lib/video/types"
import enMessages from "@/messages/en.json"
import frMessages from "@/messages/fr.json"
import { NODE_COLOR_NAMES, NOTE_TONES } from "@/types/canvas"

let checks = 0
/** Layout problems, reported together: one is rarely alone. */
let problems: string[] = []
function expect(holds: boolean, problem: string) {
  if (!holds) problems.push(problem)
}

function check(name: string, run: () => void) {
  problems = []
  run()
  if (problems.length > 0) {
    assert.fail(`${name}: ${problems.length} problems\n  ${problems.slice(0, Number(process.env.SHOW ?? 12)).join("\n  ")}`)
  }
  checks += 1
  console.log(`ok - ${name}`)
}

// Text measures, from the font files.

interface FontFile {
  unitsPerEm: number
  hasGlyphForCodePoint: (code: number) => boolean
  glyphForCodePoint: (code: number) => { advanceWidth: number }
}

const require = createRequire(import.meta.url)
const fontkit = require("next/dist/compiled/@next/font/dist/fontkit") as { default: (data: Buffer) => FontFile }
const nextFonts = "node_modules/next/dist/next-devtools/server/font"
const GEIST = fontkit.default(readFileSync(`${nextFonts}/geist-latin.woff2`))
const GEIST_MONO = fontkit.default(readFileSync(`${nextFonts}/geist-mono-latin.woff2`))
const EXCALIFONT = fontkit.default(readFileSync("app/fonts/excalifont/Excalifont-Regular.woff2"))
/** The files are measured at their regular weight; bolder letters are wider. */
const BOLDER = { 400: 1, 500: 1.02, 600: 1.045, 700: 1.07 }

const STACKS = { sans: [GEIST], mono: [GEIST_MONO], sketch: [EXCALIFONT, GEIST] }
/** Widths in em, by font stack and letter: finding a glyph is slow. */
const letterWidths = { sans: new Map<string, number>(), mono: new Map<string, number>(), sketch: new Map<string, number>() }

function letterWidth(stack: keyof typeof STACKS, letter: string): number {
  let width = letterWidths[stack].get(letter)
  if (width === undefined) {
    const code = letter.codePointAt(0)!
    const font = STACKS[stack].find((item) => item.hasGlyphForCodePoint(code))
    width = font ? font.glyphForCodePoint(code).advanceWidth / font.unitsPerEm : 1
    letterWidths[stack].set(letter, width)
  }
  return width
}

function measureIn(theme: VideoTheme): Measure {
  return (text, { family, weight, size }) => {
    const sketch = theme === "sketch" && family === "sans"
    const stack = sketch ? "sketch" : family
    let units = 0
    for (const letter of text) units += letterWidth(stack, letter)
    return units * size * (sketch || family === "mono" ? 1 : BOLDER[weight])
  }
}

const palette = { fill: "#ffffff", stroke: "#334455", text: "#112233" }
const COLORS: VideoColors = {
  dark: false,
  base: "#eef2f4",
  elevated: "#ffffff",
  subtle: "#e3e8ec",
  border: "#14202b2e",
  primary: "#14202b",
  secondary: "#344250",
  muted: "#56636f",
  accent: "#5b4cf0",
  accentInk: "#4a3bd9",
  accentOn: "#ffffff",
  success: "#0f766e",
  warning: "#92610a",
  error: "#b42323",
  edge: "#3b4754",
  logoBadge: "rgba(0, 0, 0, 0)",
  nodes: Object.fromEntries(NODE_COLOR_NAMES.map((name) => [name, palette])) as VideoColors["nodes"],
  notes: Object.fromEntries(NOTE_TONES.map((tone) => [tone, palette])) as VideoColors["notes"],
}

const LOCALES = [
  ["en", enMessages],
  ["fr", frMessages],
] as const

/** Everything exportable from each template, in both languages. */
const CASES = LOCALES.flatMap(([locale, messages]) => {
  const t = createTranslator({ locale, messages }) as unknown as RawTranslate
  return CANVAS_TEMPLATES.flatMap((template) => {
    const { nodes, edges } = instantiateTemplate(
      template,
      localizeTemplate(template, (key, values) =>
        t(`editor.templates.items.${template.messageKey}.canvas.${key}`, values as Record<string, string>),
      ),
      "check",
    )
    const stories = videoStoriesOf(t, { flows: playableFlows(nodes, edges), nodes, edges, projectName: template.id })
    return stories.sources.map((source) => ({ id: `${locale} ${source.id.split(":")[0]} ${template.id}`, nodes, edges, stories, source }))
  })
})
type Case = (typeof CASES)[number]

const scenes = new Map<string, VideoScene>()

/** A format only changes the frame: the diagram itself is built once. */
function sceneOf(item: Case, preset: VideoPresetId, theme: VideoTheme = "light"): VideoScene {
  const key = `${item.id}|${theme}`
  const scene = scenes.get(key) ?? newScene(item, "wide", theme)
  scenes.set(key, scene)
  const { frame, safe } = VIDEO_PRESETS[preset]
  return { ...scene, preset, frame, safe }
}

function newScene(item: Case, preset: VideoPresetId, theme: VideoTheme): VideoScene {
  const { story, texts } = item.stories.storyOf(item.source as VideoSource, { format: "mp4", caption: true })
  const { nodes, edges, stories } = item
  return buildScene({ nodes, edges, story, texts, names: stories.sceneNames, preset, format: "mp4", theme, colors: COLORS, speed: 1 })
}

const TOLERANCE = 1.5
function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x - TOLERANCE &&
    inner.y >= outer.y - TOLERANCE &&
    inner.x + inner.width <= outer.x + outer.width + TOLERANCE &&
    inner.y + inner.height <= outer.y + outer.height + TOLERANCE
  )
}

/** The letters' box of a text item, or null for other items. */
function textBox(item: DrawItem, at = { x: 0, y: 0 }): Box | null {
  if (item.type !== "text") return null
  const left = item.align === "center" ? item.x - item.width / 2 : item.x
  return { x: at.x + left, y: at.y + item.y - item.font.size * 0.75, width: item.width, height: item.font.size }
}

check("every template has a story or a path, and a lesson, in both languages", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const [locale] of LOCALES) {
      const kinds = CASES.filter((item) => item.id.startsWith(locale) && item.id.endsWith(` ${template.id}`)).map((item) => item.source.kind)
      assert.ok(kinds.includes("lesson") && kinds.some((kind) => kind !== "lesson"), `${locale} ${template.id}`)
    }
  }
})

check("scene: every component, connection, zone and note shown by the story, pills clear of the cards, zones around their members", () => {
  assert.deepEqual(newScene(CASES[0], "vertical", "sketch"), sceneOf(CASES[0], "vertical", "sketch"))
  for (const item of CASES) {
    const scene = sceneOf(item, "wide")
    const shown = new Set(scene.steps.at(-1)!.shown)
    const drawn = [...scene.nodes, ...scene.zones, ...scene.notes, ...scene.edges].map((part) => part.id)
    assert.deepEqual([...drawn].sort(), [...shown].sort(), item.id)
    if (item.source.kind === "lesson" && findLessons(item.nodes, item.edges).length === 1) {
      assert.equal(scene.nodes.length + scene.zones.length + scene.notes.length, item.nodes.length, `${item.id}: the whole canvas`)
      assert.equal(scene.edges.length, item.edges.length)
    }
    for (const edge of scene.edges) {
      const protocol = item.edges.find((other) => other.id === edge.id)?.data?.protocol
      assert.equal(edge.label?.text ?? null, protocol ? edgeProtocolName(protocol) : null, `${item.id} ${edge.id}`)
      for (const point of edge.points) assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y))
      if (!edge.label) continue
      const { x, y, width, height } = edge.label
      for (const node of scene.nodes) {
        const { box } = node
        const over = Math.min(x + width / 2, box.x + box.width) - Math.max(x - width / 2, box.x)
        const down = Math.min(y + height / 2, box.y + box.height) - Math.max(y - height / 2, box.y)
        expect(over <= 4 || down <= 4, `${item.id}: ${edge.label.text} covers ${node.label} (${over.toFixed()} × ${down.toFixed()})`)
      }
    }
    for (const node of scene.nodes) {
      const zone = scene.zones.find((other) => other.id === node.zone)
      if (zone) expect(isInside(node.box, zone.box), `${item.id}: ${node.label} in ${zone.label}`)
      for (const other of scene.nodes) {
        if (other.id <= node.id) continue
        const over = Math.min(node.box.x + node.box.width, other.box.x + other.box.width) - Math.max(node.box.x, other.box.x)
        const down = Math.min(node.box.y + node.box.height, other.box.y + other.box.height) - Math.max(node.box.y, other.box.y)
        expect(over <= 0 || down <= 0, `${item.id}: ${node.label} covers ${other.label} (${over.toFixed()} × ${down.toFixed()})`)
      }
    }
  }
})

function checkOverlays(id: string, scene: VideoScene, layout: VideoLayout) {
  const { frame, safe } = scene
  const safeBox = { x: safe.left, y: safe.top, width: frame.width - safe.left - safe.right, height: frame.height - safe.top - safe.bottom }
  const parts: [string, Overlay[]][] = [
    ["title", layout.title],
    ...layout.steps.map((overlays, index): [string, Overlay[]] => [`step ${index + 1}`, overlays]),
    ...layout.interludes.map((overlays, index): [string, Overlay[]] => [`interlude ${index + 1}`, overlays]),
    ["end", layout.end],
    ["mark", [layout.mark]],
  ]
  for (const [part, overlays] of parts) {
    for (const overlay of overlays) {
      const where = `${id}, ${part}, ${overlay.key.slice(0, 40)}`
      expect(isInside(overlay.box, safeBox), `${where} leaves the safe area: ${JSON.stringify(overlay.box)}`)
      for (const item of overlay.items) {
        const box = textBox(item, overlay.box)
        if (!box || item.type !== "text") continue
        expect(!item.isCut, `${where}: "${item.text}" is cut`)
        expect(isInside(box, overlay.box), `${where}: "${item.text}" leaves its card ${JSON.stringify([box, overlay.box])}`)
      }
    }
    // The fixed cards of a part never cover each other.
    const cards = overlays.filter((overlay) => /^(header|chips|metrics|caption$|panel$|role)/.test(overlay.key))
    for (const [index, a] of cards.entries()) {
      for (const b of cards.slice(index + 1)) {
        const over = Math.min(a.box.x + a.box.width, b.box.x + b.box.width) - Math.max(a.box.x, b.box.x)
        const down = Math.min(a.box.y + a.box.height, b.box.y + b.box.height) - Math.max(a.box.y, b.box.y)
        expect(over <= 1 || down <= 1, `${id}, ${part}: ${a.key.slice(0, 30)} covers ${b.key.slice(0, 30)}`)
      }
    }
  }
}

for (const preset of VIDEO_PRESET_IDS) {
  check(`layout ${VIDEO_PRESETS[preset].ratio}: text in the safe area and in its card, nothing cut, active part in the frame (${CASES.length} videos)`, () => {
    let smallest = Infinity
    let blocked = 0
    let callouts = 0
    let tours = 0
    for (const item of CASES) {
      // Dark only changes colors.
      for (const theme of ["light", "sketch"] as const) {
        const scene = sceneOf(item, preset, theme)
        const layout = layoutVideo(scene, measureIn(theme))
        const id = `${item.id} ${theme}`
        checkOverlays(id, scene, layout)
        for (const node of scene.nodes) {
          const own = { x: 0, y: 0, width: node.box.width, height: node.box.height }
          for (const text of layout.nodes[node.id].items) {
            const box = textBox(text)
            if (!box || text.type !== "text") continue
            expect(!text.isCut, `${id}: "${text.text}" is cut on ${node.label}`)
            expect(isInside(box, own), `${id}: "${text.text}" leaves ${node.label}`)
          }
        }
        scene.steps.forEach((step, index) => {
          const camera = layout.cameras[index]
          const tour = layout.tours[index]
          // A long lesson route is followed connection by connection.
          if (tour) {
            tours += 1
            for (const stop of tour.stops) smallest = Math.min(smallest, stop.scale * 20)
            step.active.forEach((packet, hop) => {
              const at = TOUR_INTRO_MS + hop * STEP_TRAVEL_MS + 800
              const view = tourCamera(camera, tour, at)
              const seen = onScreen(hopBounds(scene, packet.edgeId), view)
              expect(isInside(seen, layout.area), `${id}, step ${index + 1}, connection ${hop + 1} leaves the area`)
            })
            return
          }
          smallest = Math.min(smallest, camera.scale * 20)
          // Nothing new and no route: the camera of the step before stays.
          if (step.loop && step.active.length === 0 && appearingIn(scene, index).length === 0) return
          // Without a route, what appears is in view (a far note may not be).
          const fresh = step.loop && step.active.length === 0 ? appearingIn(scene, index) : []
          const seen = onScreen(fresh.length > 0 ? unionOf(fresh) : activeBounds(scene, index), camera)
          expect(isInside(seen, layout.area), `${id}, step ${index + 1}: the active part leaves the diagram's area ${JSON.stringify([seen, layout.area])}`)
          const lit = scene.nodes.filter((node) => step.lit.includes(node.id)).map((node) => onScreen(node.outline, camera))
          for (const overlay of layout.steps[index].filter((part) => part.key.startsWith("role:"))) {
            callouts += 1
            const covers = lit.some(
              (box) =>
                Math.min(overlay.box.x + overlay.box.width, box.x + box.width) - Math.max(overlay.box.x, box.x) > 1 &&
                Math.min(overlay.box.y + overlay.box.height, box.y + box.height) - Math.max(overlay.box.y, box.y) > 1,
            )
            if (covers) blocked += 1
          }
        })
      }
    }
    expect(blocked === 0, `${blocked} of ${callouts} role callouts cover a lit component`)
    console.log(`     smallest component name on screen: ${smallest.toFixed(1)} units; ${callouts} role callouts; ${tours} lesson steps followed`)
    // Large enough to read on a phone.
    expect(preset === "wide" || smallest >= 6, `component names of ${smallest.toFixed(1)} units`)
  })
}

check("camera: still for 200 ms, then an eased move of 600 to 900 ms", () => {
  const frame = { width: 1080, height: 1920 }
  const from = { scale: 1, x: 0, y: 0 }
  for (const to of [{ scale: 1, x: 20, y: 0 }, { scale: 1.6, x: -400, y: -900 }]) {
    const length = cameraMoveMs(from, to, frame)
    assert.ok(length >= 600 && length <= 900, String(length))
    assert.deepEqual(cameraAt(from, to, 0, frame), from)
    assert.deepEqual(cameraAt(from, to, 200, frame), from)
    assert.deepEqual(cameraAt(from, to, 200 + length, frame), to)
    let last = 0
    for (let ms = 200; ms <= 200 + length; ms += 1000 / 60) {
      const at = (cameraAt(from, to, ms, frame).x - from.x) / (to.x - from.x)
      assert.ok(at >= last, "never goes back")
      last = at
    }
  }
})

// Draw lists: a stand-in 2D context that writes down what it is asked.

class RecordedPath {
  readonly log: string[] = []
  constructor(d?: string) {
    if (d) this.log.push(d)
  }
}
for (const name of ["moveTo", "lineTo", "closePath", "ellipse", "arc", "roundRect", "rect", "quadraticCurveTo"]) {
  Object.defineProperty(RecordedPath.prototype, name, {
    value(this: RecordedPath, ...values: unknown[]) {
      this.log.push(`${name}(${values.join()})`)
    },
  })
}

function recorder() {
  const log: string[] = []
  const describe = (value: unknown): string =>
    value instanceof RecordedPath ? value.log.join(";") : typeof value === "object" && value !== null ? JSON.stringify(value) : String(value)
  const state: Record<string, unknown> = { globalAlpha: 1, filter: "none" }
  const ctx = new Proxy(state, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === "getTransform") return () => ({ a: 1 })
      return (...values: unknown[]) => {
        log.push(`${name}(${values.map(describe).join()})`)
        if (name.startsWith("create")) return { addColorStop: (...stop: unknown[]) => log.push(`stop(${stop.join()})`) }
        return undefined
      }
    },
    set(target, name: string, value) {
      target[name] = value
      log.push(`${name}=${describe(value)}`)
      return true
    },
  })
  return { ctx: ctx as unknown as Context2D, log }
}

check("the same time gives the same draw list, whatever was drawn before", () => {
  Object.assign(globalThis, { Path2D: RecordedPath })
  const picked = CASES.filter((item) => item.id === "en story url-shortener" || item.id === "fr lesson url-shortener")
  assert.equal(picked.length, 2)
  for (const item of picked) {
    for (const theme of VIDEO_THEMES) {
      const make = () => {
        // Layers are drawn once, then copied: their own draw lists count too.
        const layers: { log: string[] }[] = []
        const scene = sceneOf(item, "vertical", theme)
        const renderer = new VideoRenderer(
          scene,
          layoutVideo(scene, measureIn(theme)),
          { icons: new Map(), fonts: { sans: "a", mono: "b" } },
          { width: 1080, height: 1920 },
          (width, height) => {
            const own = recorder()
            layers.push(own)
            return { width, height, getContext: () => own.ctx, toJSON: () => own.log.join("\n") } as unknown as OffscreenCanvas
          },
        )
        return (time: number) => {
          const { ctx, log } = recorder()
          renderer.draw(ctx, time)
          return log.join("\n")
        }
      }
      const { timeline } = sceneOf(item, "vertical", theme)
      const times = [0, 3.01, 3.3, 5, timeline.steps[3].start + 0.4, timeline.steps[3].start + 1.8, timeline.end.start + 0.3, timeline.total - 0.01]
      for (const interlude of timeline.interludes) times.push(interlude.start + 0.1, interlude.end + 0.1)
      const forwards = make()
      const backwards = make()
      const first = new Map(times.map((time) => [time, forwards(time)]))
      for (const time of [...times].reverse()) assert.ok(backwards(time) === first.get(time), `${item.id} ${theme} at ${time}`)
      assert.equal(new Set(first.values()).size, times.length, "different moments differ")
      // 60 fps: while a packet travels, no two frames in a row are the same.
      // (a lesson step without a route, once settled, is still).
      const moving = sceneOf(item, "vertical", theme).steps.findIndex((step, index) => index > 0 && step.active.length > 0)
      const start = timeline.steps[moving].start + 0.5
      let last = ""
      for (let frame = 0; frame < 20; frame += 1) {
        const now = forwards(start + frame / 60)
        assert.notEqual(now, last, `${item.id}: a repeated frame`)
        last = now
      }
      // Both fonts, and nothing else.
      const fonts = new Set([...first.values()].join("\n").match(/(?:^|\n)font=[^\n]*/g)?.map((font) => font.split("px ")[1]))
      assert.ok([...fonts].every((font) => font === "a" || font === "b"), [...fonts].join())
    }
  }
})

check("formats: the sizes offered match their ratio and are even; safe areas; GIF in 16:9 and 1:1 only", () => {
  for (const id of VIDEO_PRESET_IDS) {
    const { frame, mp4, gif } = VIDEO_PRESETS[id]
    assert.equal(Math.min(frame.width, frame.height), 1080)
    for (const size of gif ? [...mp4, gif] : mp4) {
      assert.ok(Math.abs(size.width / size.height - frame.width / frame.height) < 1e-9, `${id} ${size.id}`)
      assert.ok(size.width % 2 === 0 && size.height % 2 === 0)
    }
  }
  const { safe, frame } = VIDEO_PRESETS.vertical
  assert.ok(safe.top >= frame.height * 0.14 && safe.bottom >= frame.height * 0.2 && safe.right >= frame.width * 0.12)
  assert.deepEqual(VIDEO_PRESET_IDS.map((id) => VIDEO_PRESETS[id].gif && [VIDEO_PRESETS[id].gif.width, VIDEO_PRESETS[id].gif.height]), [[960, 540], [720, 720], null, null])
  assert.deepEqual([...VIDEO_SPEEDS], [0.5, 1, 1.5, 2])
  assert.deepEqual([...MP4_FRAME_RATES], [60, 30])
  assert.deepEqual(platformsTooShortFor(VIDEO_PRESETS.square, 141).map((limit) => limit.name), ["X"])
  assert.deepEqual(platformsTooShortFor(VIDEO_PRESETS.square, 140), [])
  assert.equal(formatVideoTime(140), "2:20")
  const gifMs = Array.from({ length: 300 }, (_, at) => gifDelayMs(at, 15)).reduce((a, b) => a + b, 0)
  assert.equal(gifMs, 20_000)
})

check("encoder: level and bit rate per size, hardware first, and the size used when one is refused", () => {
  const { wide, vertical } = VIDEO_PRESETS
  const [hd, fullHd, quad, ultra] = wide.mp4
  assert.deepEqual([hd, fullHd, quad, ultra].map((size) => h264Level(size, 60)), ["2a", "2a", "33", "34"], "4.2, 4.2, 5.1, 5.2")
  assert.deepEqual([fullHd, quad, ultra].map((size) => videoBitrate(size, 60) / 1e6), [12, 20, 40])
  assert.ok(videoBitrate(fullHd, 30) < videoBitrate(fullHd, 60), "30 fps makes a smaller file")
  for (const id of VIDEO_PRESET_IDS) for (const size of VIDEO_PRESETS[id].mp4) for (const fps of MP4_FRAME_RATES) h264Level(size, fps)
  const tries = encoderCandidates(ultra, 60)
  assert.equal(tries[0].codec, "avc1.640034")
  assert.deepEqual(tries.map((settings) => settings.hardwareAcceleration), [...Array(3).fill("prefer-hardware"), ...Array(3).fill("prefer-software")])
  assert.ok(tries.every((settings) => settings.width === 3840 && settings.bitrate === 40_000_000 && settings.framerate === 60))
  assert.equal(supportedSize(wide.mp4, "2160", () => true)?.id, "2160")
  assert.equal(supportedSize(wide.mp4, "2160", (size) => size.id !== "2160")?.id, "1440", "4K refused: 1440p")
  assert.equal(supportedSize(vertical.mp4, "2160", (size) => size.id === "1080")?.id, "1080")
  assert.equal(supportedSize(vertical.mp4, "720", () => true)?.id, "1080", "a size the format lacks")
  assert.equal(supportedSize(wide.mp4, "1080", () => false), null)
  assert.ok(isHeavyExport(ultra, 121) && !isHeavyExport(ultra, 119) && !isHeavyExport(quad, 170))
  assert.ok(estimatedExportSeconds(ultra, 60, 120, "mp4") > estimatedExportSeconds(fullHd, 60, 120, "mp4"))
  assert.equal(frameCount({ timeline: { ...sceneOf(CASES[0], "wide").timeline, total: 120 }, fps: 60 }), 7200)
})

check("the file is written in parts: the head can be rewritten, the rest only grows", () => {
  const parts = new FileParts(8)
  parts.write(new Uint8Array([0, 0, 1, 2, 3, 4, 5, 6]), 0)
  parts.write(new Uint8Array([7, 8, 9]), 8)
  parts.write(new Uint8Array([9, 9]), 0)
  assert.equal(parts.blob("video/mp4").size, 11)
  assert.throws(() => parts.write(new Uint8Array([1]), 20))
})

check("texts: wrapping, numbers that count up, and the characters each font file must hold", () => {
  const width = (text: string) => text.length
  assert.deepEqual(wrapText("one two three", 7, width), ["one two", "three"])
  assert.deepEqual(wrapText("abcdefgh", 3, width), ["abc", "def", "gh"])
  const count = countUpTo("4,000/s", "1,000/s")!
  assert.equal(countText(count, 0), "1,000/s")
  assert.equal(countText(count, 1), "4,000/s")
  for (const text of ["25 ms", "4,000/s", "99.99 %", "99,99 %", "4 000/s", "~10 GB"]) assert.equal(countText(countUpTo(text, null)!, 1), text)
  assert.equal(countUpTo("—", null), undefined)
  assert.ok(rangeHolds("U+0000-00FF, U+2191", new Set([0x2191])))
  assert.ok(!rangeHolds("U+0100-02BA", new Set([0x41])))
  assert.ok(charactersOf(sceneOf(CASES[0], "wide")).has("0".codePointAt(0)!))
})

/** What the muxer reads of a chunk; Node.js has no WebCodecs. */
class FakeChunk {
  readonly duration = 33_333
  readonly byteLength = 4
  constructor(
    readonly type: "key" | "delta",
    readonly timestamp: number,
  ) {}
  copyTo(target: Uint8Array) {
    target.set([1, 2, 3, 4])
  }
}

/** A `VideoEncoder` that fails after `failAfter` frames on the graphics card. */
function fakeEncoder(failAfter: number, used: string[]) {
  return class {
    state = "configured"
    encodeQueueSize = 0
    private frames = 0
    private mode = ""
    constructor(private readonly init: VideoEncoderInit) {}
    configure({ hardwareAcceleration }: VideoEncoderConfig) {
      this.mode = hardwareAcceleration ?? ""
      used.push(this.mode)
    }
    encode() {
      if (this.mode === "prefer-hardware" && this.frames >= failAfter) {
        this.init.error(new DOMException("Encoding error.", "EncodingError"))
        return
      }
      const chunk = new FakeChunk(this.frames === 0 ? "key" : "delta", Math.round((this.frames * 1_000_000) / 30))
      this.frames += 1
      this.init.output(chunk as unknown as EncodedVideoChunk, {
        decoderConfig: { codec: "avc1.64002a", description: new Uint8Array([1, 100, 0, 42]) },
      })
    }
    async flush() {}
    close() {
      this.state = "closed"
    }
  }
}

async function checkEncoderFailures() {
  const size = { id: "1080", width: 1920, height: 1080 }
  const options = encoderCandidates(size, 30)
  const timeline = { ...sceneOf(CASES[0], "wide").timeline, total: 1 }
  const source = { width: 1920, height: 1080, fps: 30, timeline, draw: () => undefined }
  const surface = { canvas: {} as OffscreenCanvas, ctx: {} as Context2D }
  const encodeWith = async (failAfter: number, isCancelled = () => false) => {
    const used: string[] = []
    Object.assign(globalThis, {
      EncodedVideoChunk: FakeChunk,
      VideoEncoder: fakeEncoder(failAfter, used),
      VideoFrame: class {
        close() {}
      },
    })
    const blob = await encodeMp4(source, options, surface, { onProgress: () => undefined, isCancelled })
    return { used, bytes: blob.size }
  }
  const whole = await encodeWith(Infinity)
  assert.deepEqual(whole.used, ["prefer-hardware"])
  // Refused at once: the other profiles of the graphics card, then software.
  const refused = await encodeWith(0)
  assert.deepEqual(refused.used, [...Array(3).fill("prefer-hardware"), "prefer-software"])
  // Failed part way: straight to software, from the first frame.
  const halfway = await encodeWith(12)
  assert.deepEqual(halfway.used, ["prefer-hardware", "prefer-software"])
  assert.equal(halfway.bytes, whole.bytes, "the file starts over, whole")
  let asked = 0
  await assert.rejects(encodeWith(Infinity, () => (asked += 1) > 10), VideoCancelledError)
  checks += 1
  console.log("ok - encoder failures: the next settings, software after a failure part way, and cancelling")
}

async function main() {
  await checkEncoderFailures()
  console.log(`\n${checks} video checks passed.`)
}

void main()
