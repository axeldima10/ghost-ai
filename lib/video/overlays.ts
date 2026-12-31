import type { LessonTag } from "@/lib/lessons/types"
import { countUpTo, shifted, Stack, type Block, type DrawItem, type Measure, type RectItem, type TextFont } from "@/lib/video/drawing"
import type {
  CaptionTexts,
  EndTexts,
  InterludeTexts,
  LessonPanelTexts,
  MetricTexts,
  RoleTexts,
  TitleTexts,
} from "@/lib/video/texts"
import { fade, type VideoColors } from "@/lib/video/types"

/**
 * The overlays of the videos (specs 47c, 49): title, caption, callouts,
 * chips, lesson panel, end card. Each builder lays one piece out in design
 * units; `scale` shrinks its text when a format has less room.
 */

export interface Kit {
  colors: VideoColors
  measure: Measure
}

type Tone = "accent" | "muted" | "success" | "warning" | "error"

const sans = (size: number, weight: TextFont["weight"] = 400): TextFont => ({ family: "sans", weight, size })
const mono = (size: number, weight: TextFont["weight"] = 400): TextFont => ({ family: "mono", weight, size })

/** An elevated card behind an overlay. */
export function panel(colors: VideoColors, width: number, height: number, radius = 26): RectItem {
  return {
    type: "rect",
    x: 0,
    y: 0,
    width,
    height,
    radius,
    fill: fade(colors.elevated, 0.97),
    stroke: colors.border,
    lineWidth: 1.5,
    shadow: { blur: 44, y: 18, color: colors.dark ? "rgba(0, 0, 0, 0.5)" : "rgba(15, 23, 42, 0.14)" },
  }
}

function toneInk(colors: VideoColors, tone: Tone): string {
  return { accent: colors.accentInk, muted: colors.muted, success: colors.success, warning: colors.warning, error: colors.error }[tone]
}

export function chip({ colors, measure }: Kit, text: string, tone: Tone, scale = 1): Block {
  const font = sans(18 * scale, 600)
  const width = measure(text, font) + 30 * scale
  const height = 36 * scale
  const fill = tone === "muted" ? fade(colors.primary, 0.07) : fade(tone === "accent" ? colors.accent : toneInk(colors, tone), 0.15)
  return {
    width,
    height,
    items: [
      { type: "rect", x: 0, y: 0, width, height, radius: height / 2, fill },
      {
        type: "text",
        x: 15 * scale,
        y: height / 2 + font.size * 0.355,
        text,
        font,
        color: toneInk(colors, tone),
        width: width - 30 * scale,
      },
    ],
  }
}

/** Lucide's "ghost" (ISC), as in `GhostMark`. */
const GHOST =
  "M15 10v1M9 10v1M7.528 20.472a1.6 1.6 0 0 1 2.277 0l1.057 1.056a1.6 1.6 0 0 0 2.276 0l1.057-1.056a1.6 1.6 0 0 1 2.277 0l1.114 1.114a1.4 1.4 0 0 0 2.414-1V10a8 8 0 0 0-16 0v10.586a1.4 1.4 0 0 0 2.414 1z"

/** The Ghost AI mark and a name next to it. */
export function brand({ colors, measure }: Kit, text: string, maxWidth: number, size = 40): Block {
  const tile = size
  const stack = new Stack(maxWidth - tile - 14, measure)
  const font = sans(size * 0.56, 600)
  stack.text(text, font, colors.secondary, { maxLines: 1, lineHeight: tile / font.size })
  const textWidth = Math.max(0, ...stack.items.map((item) => (item.type === "text" ? item.width : 0)))
  return {
    width: tile + 14 + textWidth,
    height: tile,
    items: [
      { type: "rect", x: 0, y: 0, width: tile, height: tile, radius: tile * 0.32, fill: colors.accent },
      { type: "path", x: tile * 0.22, y: tile * 0.22, d: GHOST, scale: (tile * 0.56) / 24, stroke: colors.accentOn, lineWidth: 2 },
      ...shifted(stack.items, tile + 14, 0),
    ],
  }
}

function row(blocks: readonly Block[], gap: number): Block {
  const items: DrawItem[] = []
  let x = 0
  for (const block of blocks) {
    items.push(...shifted(block.items, x, 0))
    x += block.width + gap
  }
  return { items, width: Math.max(x - gap, 0), height: Math.max(0, ...blocks.map((block) => block.height)) }
}

/**
 * The chapter chips: done ✓, current, to come. Without room for every name,
 * the other chapters keep only their number.
 */
export function chapterChips(kit: Kit, labels: readonly string[], current: number, maxWidth: number): Block {
  const build = (short: boolean, scale: number) =>
    row(
      labels.map((label, index) => {
        const text = short && index !== current ? label.split(" · ")[0] : label
        return chip(kit, index < current ? `${text} ✓` : text, index === current ? "accent" : "muted", scale)
      }),
      10,
    )
  for (const [short, scale] of [[false, 1], [true, 1], [true, 0.85], [true, 0.7]] as const) {
    const block = build(short, scale)
    if (block.width <= maxWidth) return block
  }
  return build(true, 0.6)
}

/** The title card's words: kicker, name, description. */
export function titleBlock(kit: Kit, texts: TitleTexts, width: number, scale: number): Block {
  const { colors, measure } = kit
  const big = sans(84 * scale, 700)
  return new Stack(width, measure)
    .add(chip(kit, texts.kicker, "accent", Math.max(scale, 0.9)))
    .gap(30 * scale)
    .text(texts.lead ?? "", big, colors.primary, { lineHeight: 1.1, spacing: -1.4 * scale })
    .text(texts.name, big, { from: colors.accentInk, to: colors.accent, width }, { lineHeight: 1.1, spacing: -1.4 * scale })
    .gap(texts.description ? 26 * scale : 0)
    .text(texts.description ?? "", sans(30 * scale), colors.secondary, { lineHeight: 1.45 })
    .done()
}

/** The title's card: the chapters, or what the lesson teaches. */
export function titleList(kit: Kit, card: NonNullable<TitleTexts["card"]>, width: number, scale: number): Block {
  const { colors, measure } = kit
  const pad = 38 * scale
  const stack = new Stack(width, measure).gap(pad)
  const inner = { x: pad, width: width - pad * 2 }
  stack.text(card.heading, sans(19 * scale, 600), colors.muted, inner).gap(20 * scale)
  card.items.forEach((item, index) => {
    if (index > 0) {
      stack.gap(20 * scale)
      stack.items.push({ type: "rect", x: pad, y: stack.y, width: inner.width, height: 1.5, radius: 0, fill: colors.border })
      stack.gap(21.5 * scale)
    }
    const top = stack.y
    stack.text(item.number, mono(28 * scale, 600), colors.accentInk, { ...inner, lineHeight: 1.3 })
    stack.y = top
    const text = { x: pad + 58 * scale, width: inner.width - 58 * scale }
    stack.text(item.title, sans(26 * scale, 600), colors.primary, text)
    stack.text(item.detail ?? "", sans(21 * scale), colors.muted, text)
  })
  const content = stack.gap(pad).done()
  return { ...content, items: [panel(colors, width, content.height, 30), ...content.items] }
}

export function footer({ colors, measure }: Kit, text: string, width: number): Block {
  return new Stack(width, measure).text(text, sans(21), colors.muted, { maxLines: 1 }).done()
}

/** The caption's content: the step box, then the route, the request and its sentence. */
export function captionContent(kit: Kit, texts: CaptionTexts, width: number, scale: number, wide: boolean): Block {
  const { colors, measure } = kit
  const pad = (wide ? 38 : 30) * scale
  const side = (wide ? 92 : 84) * scale
  const left = pad + side + (wide ? 38 : 26) * scale
  const inner = { x: left, width: width - left - pad }
  const stack = new Stack(width, measure).gap(pad * 0.75)
  const routeFont = sans(22 * scale, 500)
  const routeTop = stack.y
  const response = texts.response ? measure(texts.response, routeFont) + 16 * scale : 0
  stack.text(texts.route, routeFont, colors.muted, { ...inner, width: inner.width - response })
  if (texts.response) {
    const after = stack.y
    const first = stack.items.find((item) => item.type === "text")
    const x = left + (first?.type === "text" ? first.width : 0) + 16 * scale
    stack.y = routeTop
    stack.text(texts.response, routeFont, colors.accentInk, { x, width: response })
    stack.y = after
  }
  if (texts.message) {
    stack.gap(6 * scale)
    stack.text(texts.message, mono((wide ? 31 : 28) * scale, 600), colors.accentInk, { ...inner, typed: true, lineHeight: 1.3 })
  }
  if (texts.text) {
    stack.gap(8 * scale)
    stack.text(texts.text, sans(26 * scale), colors.secondary, inner)
  }
  if (texts.details) {
    stack.gap(6 * scale)
    stack.text(texts.details, mono(20 * scale), colors.muted, inner)
  }
  const height = Math.max(stack.gap(pad * 0.75).y, side + pad)
  const number = new Stack(side, measure)
    .text(texts.number, sans(37 * scale, 700), colors.accentInk, { align: "center", lineHeight: 1.1 })
    .text(texts.of, sans(17 * scale), colors.muted, { align: "center", lineHeight: 1.25 })
    .done()
  // On a tall caption the step box stays next to the route.
  const top = wide ? (height - side) / 2 : pad * 0.75 + 4
  return {
    width,
    height,
    items: [
      { type: "rect", x: pad, y: top, width: side, height: side, radius: 24 * scale, fill: fade(colors.accent, 0.15) },
      ...shifted(number.items, pad, top + (side - number.height) / 2),
      ...stack.items,
    ],
  }
}

/** A role callout, without its arrow (its side depends on where it goes). */
export function calloutBlock({ colors, measure }: Kit, texts: RoleTexts, width: number, scale: number): Block {
  const pad = 22 * scale
  const inner = { x: pad, width: width - pad * 2 }
  const content = new Stack(width, measure)
    .gap(pad * 0.85)
    .text(texts.heading, sans(18 * scale, 600), colors.accentInk, { ...inner, lineHeight: 1.35 })
    .gap(7 * scale)
    .text(texts.body, sans(21 * scale), colors.primary, inner)
    .gap(pad * 0.9)
    .done()
  return { ...content, items: [panel(colors, width, content.height, 22), ...content.items] }
}

export function interludeBlock({ colors, measure }: Kit, texts: InterludeTexts, width: number): Block {
  const pad = 54
  const inner = { x: pad, width: width - pad * 2, align: "center" as const }
  const content = new Stack(width, measure)
    .gap(pad * 0.85)
    .text(texts.kicker, sans(22, 600), colors.accentInk, inner)
    .gap(14)
    .text(texts.name, sans(50, 700), colors.primary, { ...inner, lineHeight: 1.18, spacing: -0.5 })
    .gap(pad * 0.85)
    .done()
  return { ...content, items: [panel(colors, width, content.height, 30), ...content.items] }
}

/** The lesson's metric tiles, in one row, or two when they are too wide. */
export function metricTiles(kit: Kit, metrics: readonly MetricTexts[], maxWidth: number, scale: number): Block {
  const { colors, measure } = kit
  const tiles = metrics.map((metric): Block => {
    const labelFont = sans(16 * scale, 600)
    const valueFont = sans(30 * scale, 700)
    const oldFont = sans(20 * scale)
    const label = new Stack(1e4, measure).text(metric.label, labelFont, colors.muted).done()
    const count = metric.changed ? countUpTo(metric.value, metric.previous) : undefined
    const valueWidth = Math.max(
      measure(metric.value, valueFont),
      // While it counts down, the number starts wider.
      metric.previous && count ? measure(metric.previous, valueFont) : 0,
    )
    const oldWidth = metric.previous ? measure(metric.previous, oldFont) + 12 * scale : 0
    const labelWidth = Math.max(...label.items.map((item) => (item.type === "text" ? item.width : 0)))
    const width = Math.max(labelWidth, valueWidth + oldWidth) + 44 * scale
    const height = 88 * scale
    const items: DrawItem[] = [
      {
        ...panel(colors, width, height, 20 * scale),
        ...(metric.changed && { stroke: fade(colors.accent, 0.6), lineWidth: 2 }),
      },
      ...shifted(label.items, 22 * scale, 12 * scale),
      {
        type: "text",
        x: 22 * scale,
        y: 67 * scale,
        text: metric.value,
        font: valueFont,
        color: colors.primary,
        width: measure(metric.value, valueFont),
        ...(count && { count }),
      },
    ]
    if (metric.previous) {
      items.push({
        type: "text",
        x: (22 + 12) * scale + valueWidth,
        y: 67 * scale,
        text: metric.previous,
        font: oldFont,
        color: colors.muted,
        width: oldWidth - 12 * scale,
        strike: true,
      })
    }
    return { items, width, height }
  })
  const gap = 14 * scale
  const rows: Block[][] = [[]]
  let used = 0
  for (const tile of tiles) {
    if (used > 0 && used + tile.width > maxWidth) {
      rows.push([])
      used = 0
    }
    rows[rows.length - 1].push(tile)
    used += tile.width + gap
  }
  const stack = new Stack(maxWidth, measure)
  rows.forEach((tilesOfRow, index) => stack.gap(index > 0 ? gap : 0).add(row(tilesOfRow, gap)))
  return stack.done()
}

const TAG_TONES: Record<LessonTag, Tone> = {
  brief: "accent",
  problem: "error",
  solution: "success",
  tradeoff: "warning",
  recap: "accent",
}

/** The lesson panel's content; `foot` is the room kept for the progress bar. */
export function lessonContent(kit: Kit, texts: LessonPanelTexts, width: number, scale: number, foot: number): Block {
  const { colors, measure } = kit
  const pad = 42 * Math.max(scale, 0.75)
  const inner = { x: pad, width: width - pad * 2 }
  const stack = new Stack(width, measure).gap(pad * 0.9)
  const tag = chip(kit, texts.tag.label, TAG_TONES[texts.tag.tone], scale)
  const counterFont = mono(20 * scale)
  const top = stack.y
  stack.text(texts.counter, counterFont, colors.muted, { ...inner, lineHeight: tag.height / counterFont.size })
  stack.y = top
  stack.add(tag, pad + measure(texts.counter, counterFont) + 18 * scale)
  stack.gap(20 * scale).text(texts.title, sans(41 * scale, 700), colors.primary, { ...inner, lineHeight: 1.18, spacing: -0.4 * scale })
  texts.body.forEach((paragraph, index) => {
    stack.gap((index === 0 ? 16 : 12) * scale)
    stack.text(paragraph, sans(25 * scale), colors.secondary, { ...inner, lineHeight: 1.48 })
  })
  const box = (heading: string, lines: readonly string[], color: string, ink: string, code: boolean) => {
    const boxPad = 22 * scale
    const text = { x: boxPad, width: inner.width - boxPad * 2 }
    const content = new Stack(inner.width, measure)
      .gap(boxPad * 0.8)
      .text(heading, code ? mono(19 * scale, 600) : sans(18 * scale, 700), ink, text)
      .gap(5 * scale)
    // Code keeps its line breaks and its spaces, unless a line is too long.
    for (const line of lines) {
      if (!code) {
        content.text(line, sans(23 * scale), colors.primary, text)
        continue
      }
      const font = mono(19 * scale)
      const fits = measure(line, font) <= text.width
      content.text(fits ? line.replaceAll(" ", "\u00a0") : line, font, colors.secondary, text)
    }
    const block = content.gap(boxPad * 0.8).done()
    stack.gap(20 * scale).add(
      {
        ...block,
        items: [
          { type: "rect", x: 0, y: 0, width: inner.width, height: block.height, radius: 20 * scale, fill: fade(color, code ? 0.05 : 0.12), stroke: fade(color, code ? 0.12 : 0.28), lineWidth: 1.5 },
          ...block.items,
        ],
      },
      pad,
    )
  }
  if (texts.keyIdea) box(texts.keyIdea.label, [texts.keyIdea.text], colors.accent, colors.accentInk, false)
  if (texts.watchOut) box(texts.watchOut.label, [texts.watchOut.text], colors.warning, colors.warning, false)
  if (texts.card) box(texts.card.title, texts.card.lines, colors.primary, colors.muted, true)
  return stack.gap(foot).done()
}

export function endBlock(kit: Kit, texts: EndTexts, width: number, scale: number): Block {
  const { colors, measure } = kit
  const stack = new Stack(width, measure)
    .add(chip(kit, texts.chip, "success", Math.max(scale, 0.9)))
    .gap(24 * scale)
    .text(texts.heading, sans(64 * scale, 700), colors.primary, { lineHeight: 1.12, spacing: -1 * scale })
    .gap(20 * scale)
  for (const bullet of texts.bullets) {
    stack.gap(16 * scale)
    const top = stack.y
    stack.text("✓", sans(27 * scale, 700), colors.success)
    stack.y = top
    stack.text(bullet, sans(27 * scale), colors.secondary, { x: 42 * scale })
  }
  if (texts.note) stack.gap(26 * scale).text(texts.note, sans(21 * scale), colors.muted)
  return stack.done()
}
