/**
 * Brand colors for technology logos (since 37a). A logo is drawn in its
 * brand color (simple-icons' `hex`), nudged per theme until it reads on the
 * node fills: darkened for the light theme, lightened for the dark theme,
 * never changed when it already reads. `npm run canvas:check` checks every
 * logo against every palette fill of both themes in `app/globals.css`.
 */

/** Smallest contrast a logo keeps against a fill (WCAG, graphics: 3:1). */
export const LOGO_MIN_CONTRAST = 3

/**
 * The fills logos are adjusted against, the hardest case of each theme: a
 * logo darker than the light fills contrasts least with the darkest of them
 * (pink), a logo lighter than the dark fills with the lightest of them
 * (neutral, taken a little lighter as a margin).
 */
const LIGHT_REFERENCE = "#fadcea"
const DARK_REFERENCE = "#2a2e34"

/** Brand color of a logo per theme, as `#rrggbb`. */
export interface LogoColors {
  light: string
  dark: string
}

type Rgb = readonly [number, number, number]

function parseHex(hex: string): Rgb {
  const value = hex.replace(/^#/, "")
  return [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16)) as unknown as Rgb
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`
}

/** WCAG relative luminance of an sRGB color. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two `#rrggbb` colors. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(parseHex(a))
  const lb = luminance(parseHex(b))
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Whether `color` contrasts enough with `against` (with a small margin). */
function reads(color: string, against: string): boolean {
  return contrastRatio(color, against) >= LOGO_MIN_CONTRAST + 0.1
}

/** `color` mixed toward `target` until it contrasts enough with `against`. */
function adjust(color: Rgb, target: Rgb, against: string): string {
  for (let step = 0; step <= 50; step += 1) {
    const amount = step / 50
    const mixed = color.map((channel, index) => channel + (target[index] - channel) * amount) as unknown as Rgb
    const hex = toHex(mixed)
    if (reads(hex, against)) return hex
  }
  return toHex(target)
}

const cache = new Map<string, LogoColors>()

/**
 * Black, white and gray logos (Next.js, GitHub, Vercel…): their canonical
 * versions are black on light and white on dark, so they switch rather than
 * turn a dull gray. A chroma (max − min channel) below this counts as gray.
 */
const GRAY_CHROMA = 24

/** Near-black and near-white, for gray logos. */
const GRAY_LIGHT = "#111111"
const GRAY_DARK = "#ededed"

/** The colors a logo with brand color `hex` (`rrggbb`, no `#`) is drawn in. */
export function logoColors(hex: string): LogoColors {
  const cached = cache.get(hex)
  if (cached) return cached
  const rgb = parseHex(hex)
  const brand = toHex(rgb)
  const isGray = Math.max(...rgb) - Math.min(...rgb) < GRAY_CHROMA
  const colors = isGray
    ? {
        light: reads(brand, LIGHT_REFERENCE) ? brand : GRAY_LIGHT,
        dark: reads(brand, DARK_REFERENCE) ? brand : GRAY_DARK,
      }
    : {
        light: adjust(rgb, [0, 0, 0], LIGHT_REFERENCE),
        dark: adjust(rgb, [255, 255, 255], DARK_REFERENCE),
      }
  cache.set(hex, colors)
  return colors
}
