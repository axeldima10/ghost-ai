import type { VideoScene, VideoTheme } from "@/lib/video/types"
import type { FontFamilies } from "@/lib/video/render"

/**
 * The videos' fonts (spec 49): the app's own self-hosted files, loaded under
 * names of their own on the page (preview) and in the export worker, so both
 * draw the same letters. Missing characters fall back to a system sans or
 * mono font, never to a serif one.
 */

export interface VideoFontFace {
  family: string
  url: string
  weight: string
  unicodeRange: string
}

const SANS = "Ghost Video Sans"
const MONO = "Ghost Video Mono"
const SKETCH = "Ghost Video Sketch"

const SYSTEM_SANS = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, Arial, sans-serif'
const SYSTEM_MONO = 'ui-monospace, "Cascadia Code", Consolas, Menlo, monospace'

export function fontFamilies(theme: VideoTheme): FontFamilies {
  return {
    sans: theme === "sketch" ? `"${SKETCH}", "${SANS}", ${SYSTEM_SANS}` : `"${SANS}", ${SYSTEM_SANS}`,
    mono: `"${MONO}", ${SYSTEM_MONO}`,
  }
}

/** The page's families, as next/font names them (the first of each list is used). */
export interface PageFamilies {
  sans: string
  mono: string
  sketch: string
}

const firstFamily = (list: string) => list.split(",")[0].trim().replace(/^["']|["']$/g, "")

/** The page's `@font-face` rules of the app's fonts, with absolute file URLs. Page only. */
export function readFontFaces(families: PageFamilies): VideoFontFace[] {
  const names = new Map([
    [firstFamily(families.sans), SANS],
    [firstFamily(families.mono), MONO],
    [firstFamily(families.sketch), SKETCH],
  ])
  const faces: VideoFontFace[] = []
  const read = (rules: CSSRuleList, base: string) => {
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) {
        if (rule instanceof CSSLayerBlockRule || rule instanceof CSSMediaRule) read(rule.cssRules, base)
        continue
      }
      const family = names.get(firstFamily(rule.style.getPropertyValue("font-family")))
      const file = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1]
      if (!family || !file) continue
      faces.push({
        family,
        url: new URL(file, base).href,
        weight: rule.style.getPropertyValue("font-weight") || "400",
        unicodeRange: rule.style.getPropertyValue("unicode-range") || "U+0-10FFFF",
      })
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      read(sheet.cssRules, sheet.href ?? document.baseURI)
    } catch {
      // A browser extension's or another origin's sheet cannot be read.
    }
  }
  return faces
}

/** Whether a `unicode-range` holds any of these characters. */
export function rangeHolds(range: string, codes: ReadonlySet<number>): boolean {
  return range.split(",").some((part) => {
    const [from, to = from] = part.trim().replace(/^U\+/i, "").split("-")
    const start = Number.parseInt(from.replaceAll("?", "0"), 16)
    const end = Number.parseInt(to.replaceAll("?", "F"), 16)
    for (const code of codes) if (code >= start && code <= end) return true
    return false
  })
}

/** Every character a scene writes (its strings; more than needed is harmless). */
export function charactersOf(scene: Pick<VideoScene, "texts" | "nodes" | "zones" | "notes" | "edges">): Set<number> {
  const codes = new Set<number>()
  const add = (value: unknown) => {
    if (typeof value === "string") for (const letter of value) codes.add(letter.codePointAt(0)!)
    else if (Array.isArray(value)) value.forEach(add)
    else if (value && typeof value === "object") Object.values(value).forEach(add)
  }
  add(scene.texts)
  for (const node of scene.nodes) add([node.label, node.subtitle])
  for (const zone of scene.zones) add(zone.label)
  for (const note of scene.notes) add([note.text, note.toneLabel])
  for (const edge of scene.edges) add(edge.label?.text)
  add("0123456789")
  return codes
}

const loaded = new Map<string, Promise<void>>()

/** Loads the faces a video needs and waits until they are ready. Fails when one can't load. */
export async function loadVideoFonts(faces: readonly VideoFontFace[], codes: ReadonlySet<number>, theme: VideoTheme) {
  const fonts = (globalThis as unknown as { fonts?: FontFaceSet }).fonts ?? document.fonts
  const needed = faces.filter(
    (face) => (theme === "sketch" || face.family !== SKETCH) && rangeHolds(face.unicodeRange, codes),
  )
  for (const family of theme === "sketch" ? [SANS, MONO, SKETCH] : [SANS, MONO]) {
    if (!needed.some((face) => face.family === family)) throw new Error(`Font files missing for ${family}`)
  }
  await Promise.all(
    needed.map((face) => {
      const key = `${face.family}|${face.url}|${face.weight}`
      let ready = loaded.get(key)
      if (!ready) {
        const font = new FontFace(face.family, `url("${face.url}")`, { weight: face.weight, unicodeRange: face.unicodeRange })
        ready = font.load().then(() => {
          fonts.add(font)
        })
        ready.catch(() => loaded.delete(key))
        loaded.set(key, ready)
      }
      return ready
    }),
  )
}
