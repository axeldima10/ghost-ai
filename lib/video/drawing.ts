/**
 * What the overlays and cards of a video are made of (spec 49): plain
 * drawing items, laid out once in design units, then drawn at any size.
 * Text is measured with a function given by the caller (a canvas in the
 * browser, the font files in `canvas:check`).
 */

export interface TextFont {
  family: "sans" | "mono"
  weight: 400 | 500 | 600 | 700
  size: number
}

/** Width of a text in design units, without letter spacing. */
export type Measure = (text: string, font: TextFont) => number

/** One color, or a horizontal gradient over the item. */
export type Paint = string | { from: string; to: string; width: number }

export interface Shadow {
  blur: number
  y: number
  color: string
}

export interface RectItem {
  type: "rect"
  x: number
  y: number
  width: number
  height: number
  radius: number
  fill?: string
  stroke?: string
  lineWidth?: number
  shadow?: Shadow
}

export interface TextItem {
  type: "text"
  x: number
  /** The baseline. */
  y: number
  text: string
  font: TextFont
  color: Paint
  /** Measured, letter spacing included. */
  width: number
  align?: "center"
  spacing?: number
  strike?: boolean
  /** Types in: characters before this line, of `total` over all its lines. */
  typed?: { before: number; total: number }
  /** Counts up to its value (lesson metrics). */
  count?: CountUp
  /** Text that did not fit and was cut with "…". */
  isCut?: boolean
}

export interface PathItem {
  type: "path"
  x: number
  y: number
  /** SVG path data, scaled by `scale`. */
  d: string
  scale: number
  stroke?: string
  fill?: string
  lineWidth: number
}

export type DrawItem = RectItem | TextItem | PathItem

/** A piece laid out from (0, 0). */
export interface Block {
  items: DrawItem[]
  width: number
  height: number
}

export function shifted(items: readonly DrawItem[], dx: number, dy: number): DrawItem[] {
  return items.map((item) => ({ ...item, x: item.x + dx, y: item.y + dy }))
}

/** Text breaks at spaces; a word wider than the line breaks anywhere. */
export function wrapText(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/[ \n\t]+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word
    if (measure(joined) <= width) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    line = word
    while (measure(line) > width && line.length > 1) {
      let fits = line.length - 1
      while (fits > 1 && measure(line.slice(0, fits)) > width) fits -= 1
      lines.push(line.slice(0, fits))
      line = line.slice(fits)
    }
  }
  if (line) lines.push(line)
  return lines
}

export interface TextOptions {
  x?: number
  /** Width to wrap in; the block's by default. */
  width?: number
  lineHeight?: number
  align?: "center"
  spacing?: number
  /** Most lines; the rest is cut with "…". */
  maxLines?: number
  typed?: boolean
}

/** Stacks text and boxes from top to bottom. */
export class Stack {
  readonly items: DrawItem[] = []
  y = 0

  constructor(
    readonly width: number,
    readonly measure: Measure,
  ) {}

  gap(height: number): this {
    this.y += height
    return this
  }

  text(text: string, font: TextFont, color: Paint, options: TextOptions = {}): this {
    const { x = 0, lineHeight = 1.4, align, spacing = 0, maxLines, typed } = options
    const width = options.width ?? this.width - x
    const measured = (part: string) => this.measure(part, font) + spacing * part.length
    let lines = wrapText(text, width, measured)
    let isCut = false
    if (maxLines !== undefined && lines.length > maxLines) {
      isCut = true
      lines = lines.slice(0, maxLines)
      let end = lines[maxLines - 1]
      while (end && measured(`${end}…`) > width) end = end.slice(0, -1)
      lines[maxLines - 1] = `${end.trimEnd()}…`
    }
    const total = lines.reduce((sum, line) => sum + line.length, 0)
    const step = font.size * lineHeight
    let before = 0
    lines.forEach((line, index) => {
      this.items.push({
        type: "text",
        x: align === "center" ? x + width / 2 : x,
        // The baseline, with the capitals centered in the line.
        y: this.y + step * index + step / 2 + font.size * 0.355,
        text: line,
        font,
        color,
        width: measured(line),
        ...(align && { align }),
        ...(spacing && { spacing }),
        ...(typed && { typed: { before, total } }),
        ...(isCut && index === lines.length - 1 && { isCut }),
      })
      before += line.length
    })
    this.y += step * lines.length
    return this
  }

  add(block: Block, x = 0): this {
    this.items.push(...shifted(block.items, x, this.y))
    this.y += block.height
    return this
  }

  done(): Block {
    return { items: this.items, width: this.width, height: this.y }
  }
}

/**
 * Lays a piece out at the largest text scale that fits `height`, from 1 down
 * to `least`; at `least` it is returned whatever its height.
 */
export function fitBlock(height: number, least: number, build: (scale: number) => Block): Block {
  for (let scale = 1; scale > least; scale -= 0.03) {
    const block = build(scale)
    if (block.height <= height) return block
  }
  return build(least)
}

/** A number inside a text, counted up while the rest stays. */
export interface CountUp {
  prefix: string
  suffix: string
  from: number
  to: number
  decimals: number
  /** The thousands and decimal separators, as written. */
  group: string
  point: string
}

const NUMBER = /\d+(?:[.,  \u00a0\u202f]\d+)*/

function parseNumber(text: string) {
  const match = NUMBER.exec(text)
  if (!match) return null
  const written = match[0]
  const separators = written.match(/[^\d]/g) ?? []
  const last = separators.at(-1)
  // A separator before exactly three digits groups thousands.
  const isGrouped = last !== undefined && /[^\d]\d{3}$/.test(written)
  const point = last !== undefined && !isGrouped ? last : ""
  const group = isGrouped ? last : ((separators.length > 1 ? separators[0] : undefined) ?? "")
  const decimals = point ? written.length - written.lastIndexOf(point) - 1 : 0
  const plain = (point ? written.slice(0, -(decimals + 1)) : written).replace(/[^\d]/g, "")
  const value = Number(`${plain}${point ? `.${written.slice(-decimals)}` : ""}`)
  return {
    prefix: text.slice(0, match.index),
    suffix: text.slice(match.index + written.length),
    value,
    decimals,
    group,
    point,
  }
}

/** How a metric counts up to `text`, from the number of `previous` when it has the same unit. */
export function countUpTo(text: string, previous: string | null): CountUp | undefined {
  const to = parseNumber(text)
  if (!to) return undefined
  const before = previous ? parseNumber(previous) : null
  const from = before && before.suffix === to.suffix ? before.value : 0
  return { ...to, from, to: to.value }
}

/** The text at `share` (0 to 1) of the count. */
export function countText(count: CountUp, share: number): string {
  const value = count.from + (count.to - count.from) * share
  const [whole, fraction] = value.toFixed(count.decimals).split(".")
  const grouped = count.group ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, count.group) : whole
  return `${count.prefix}${grouped}${fraction ? `${count.point}${fraction}` : ""}${count.suffix}`
}
