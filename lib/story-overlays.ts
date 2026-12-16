import { getFontEmbedCSS, toCanvas } from "html-to-image"

import type { LessonTag } from "@/lib/lessons/types"

/**
 * The overlays of the story videos (spec 47c), built as HTML with the app's
 * fonts and colors, then rendered once to bitmaps (html-to-image). Page
 * only. Sizes are in 1280 × 720 frame units; `unit` scales them to the
 * output size. Texts come ready to show: nothing here is translated.
 */

/** The frame's colors, resolved from the chosen theme's tokens. */
export interface OverlayColors {
  dark: boolean
  background: string
  elevated: string
  border: string
  primary: string
  secondary: string
  muted: string
  accent: string
  accentInk: string
  success: string
  warning: string
  error: string
}

export interface OverlayFonts {
  sans: string
  mono: string
}

/** A color with another opacity (any CSS color the canvas understands). */
export function withAlpha(color: string, alpha: number): string {
  const [r, g, b] = rgbOf(color)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function rgbOf(color: string): [number, number, number] {
  const canvas = document.createElement("canvas")
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return [128, 128, 128]
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

/**
 * The frame's backdrop: the base color, two soft accent glows and a faint
 * dot grid. `plain` keeps the base color only (GIFs: gradients and dots
 * cost a lot in a 256-color palette).
 */
export function backdropBitmap(width: number, height: number, colors: OverlayColors, plain = false): Promise<ImageBitmap> {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("No 2D context")
  const unit = width / 1280
  ctx.fillStyle = colors.background
  ctx.fillRect(0, 0, width, height)
  if (plain) return createImageBitmap(canvas)
  const glow = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.save()
    ctx.translate(x * unit, y * unit)
    ctx.scale(rx / ry, 1)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, ry * unit)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, withAlpha(color, 0))
    ctx.fillStyle = gradient
    ctx.fillRect(-ry * unit, -ry * unit, ry * 2 * unit, ry * 2 * unit)
    ctx.restore()
  }
  glow(960, -72, 760, 380, withAlpha(colors.accent, colors.dark ? 0.32 : 0.16))
  glow(-128, 792, 620, 330, withAlpha(colors.dark ? "#2f7fbf" : colors.accent, colors.dark ? 0.2 : 0.08))
  ctx.fillStyle = withAlpha(colors.primary, colors.dark ? 0.07 : 0.09)
  const step = 22 * unit
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0.8, unit), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return createImageBitmap(canvas)
}

type Style = Partial<CSSStyleDeclaration>

function el(tag: string, style: Style, children: (Node | string | null)[] = []): HTMLElement {
  const element = document.createElement(tag)
  Object.assign(element.style, style)
  for (const child of children) {
    if (child === null) continue
    element.append(typeof child === "string" ? document.createTextNode(child) : child)
  }
  return element
}

/** Room kept around a rendered piece for its shadow. */
const SHADOW_PAD = 36

/**
 * Renders overlay pieces: each one is laid out off-screen at its frame
 * width, measured, then drawn to a bitmap with its shadow.
 */
export class OverlayStudio {
  private readonly stage: HTMLElement
  private fontCss: string | null = null
  /** Pieces are laid out one at a time on the one stage. */
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    readonly colors: OverlayColors,
    readonly fonts: OverlayFonts,
    readonly unit: number,
  ) {
    this.stage = el("div", {
      position: "fixed",
      left: "-100000px",
      top: "0",
      width: "1280px",
      pointerEvents: "none",
      fontFamily: fonts.sans,
      color: colors.primary,
      lineHeight: "1.4",
    })
    this.stage.setAttribute("aria-hidden", "true")
    document.body.appendChild(this.stage)
  }

  dispose() {
    this.stage.remove()
  }

  // Shared pieces of style.

  glass(extra: Style = {}): Style {
    const { colors } = this
    return {
      background: `linear-gradient(180deg, ${withAlpha(colors.elevated, 0.97)}, ${withAlpha(colors.elevated, 0.94)})`,
      border: `1px solid ${colors.border}`,
      borderRadius: "20px",
      boxShadow: colors.dark
        ? `0 24px 60px rgba(0,0,0,0.5), inset 0 1px 0 ${withAlpha("#ffffff", 0.08)}`
        : `0 20px 50px ${withAlpha("#0f172a", 0.12)}, inset 0 1px 0 ${withAlpha("#ffffff", 0.7)}`,
      boxSizing: "border-box",
      ...extra,
    }
  }

  chip(text: string, tone: "accent" | "muted" | "success" | "warning" | "error"): HTMLElement {
    const { colors } = this
    const ink = {
      accent: colors.accentInk,
      muted: colors.muted,
      success: colors.success,
      warning: colors.warning,
      error: colors.error,
    }[tone]
    const fill = tone === "muted" ? withAlpha(colors.primary, 0.06) : withAlpha(tone === "accent" ? colors.accent : ink, 0.14)
    return el(
      "div",
      {
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "12px",
        fontWeight: "600",
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        padding: "5px 11px",
        borderRadius: "999px",
        background: fill,
        color: ink,
        whiteSpace: "nowrap",
      },
      [text],
    )
  }

  logo(): HTMLElement {
    const { colors } = this
    return el("div", {
      width: "26px",
      height: "26px",
      borderRadius: "8px",
      flexShrink: "0",
      background: `linear-gradient(135deg, ${colors.accent}, ${colors.accentInk})`,
      boxShadow: `0 0 22px ${withAlpha(colors.accent, 0.5)}`,
    })
  }

  /** Logo and a name, top left. */
  brand(text: string): HTMLElement {
    return el(
      "div",
      { display: "flex", alignItems: "center", gap: "10px", fontWeight: "600", fontSize: "15px", color: this.colors.secondary, whiteSpace: "nowrap" },
      [this.logo(), text],
    )
  }

  /** A piece's size in frame units, laid out at `width` (or its natural width). */
  measure(piece: HTMLElement, width?: number): { width: number; height: number } {
    if (width !== undefined) piece.style.width = `${width}px`
    piece.style.boxSizing = "border-box"
    this.stage.replaceChildren(el("div", { display: "inline-block" }, [piece]))
    const box = piece.getBoundingClientRect()
    return { width: box.width, height: box.height }
  }

  /**
   * Draws a piece laid out at `width` (frame units, or its natural width).
   * Returns the bitmap and the piece's size in frame units; the bitmap
   * starts `SHADOW_PAD` units before the piece.
   */
  render(piece: HTMLElement, width?: number): Promise<{ bitmap: ImageBitmap; width: number; height: number; pad: number }> {
    const next = this.queue.then(() => this.renderNow(piece, width))
    this.queue = next.catch(() => undefined)
    return next
  }

  private async renderNow(piece: HTMLElement, width?: number) {
    const frame = el("div", { padding: `${SHADOW_PAD}px`, display: "inline-block", boxSizing: "content-box" }, [piece])
    if (width !== undefined) piece.style.width = `${width}px`
    piece.style.boxSizing = "border-box"
    this.stage.replaceChildren(frame)
    const box = piece.getBoundingClientRect()
    const outerWidth = Math.ceil(box.width) + SHADOW_PAD * 2
    const outerHeight = Math.ceil(box.height) + SHADOW_PAD * 2
    frame.style.width = `${Math.ceil(box.width)}px`
    if (this.fontCss === null) {
      this.fontCss = await getFontEmbedCSS(this.stage).catch(() => "")
    }
    const canvas = await toCanvas(frame, {
      width: outerWidth,
      height: outerHeight,
      canvasWidth: outerWidth,
      canvasHeight: outerHeight,
      pixelRatio: this.unit,
      skipAutoScale: true,
      fontEmbedCSS: this.fontCss,
    })
    return { bitmap: await createImageBitmap(canvas), width: box.width, height: box.height, pad: SHADOW_PAD }
  }
}

// The pieces of each part of the video.

export interface TitleTexts {
  brand: string
  kicker: string
  /** A short line before the name ("How it works:"), or null. */
  lead: string | null
  name: string
  description: string | null
  footer: string
  /** The glass card: numbered items (chapters, or what you'll learn). */
  card: { heading: string; items: { number: string; title: string; detail: string | null }[] } | null
}

export function titleCard(studio: OverlayStudio, texts: TitleTexts): HTMLElement[] {
  const { colors } = studio
  const left = el("div", { width: texts.card ? "620px" : "1000px" }, [
    studio.chip(texts.kicker, "accent"),
    el(
      "div",
      { fontSize: "56px", lineHeight: "1.06", fontWeight: "700", letterSpacing: "-0.02em", marginTop: "22px" },
      [
        texts.lead ? el("div", { color: colors.primary }, [texts.lead]) : null,
        el(
          "div",
          {
            background: `linear-gradient(90deg, ${colors.accentInk}, ${colors.accent})`,
            webkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            paddingBottom: "6px",
          } as Style,
          [texts.name],
        ),
      ],
    ),
    texts.description
      ? el("p", { fontSize: "20px", color: colors.secondary, marginTop: "18px", marginBottom: "0", lineHeight: "1.5" }, [texts.description])
      : null,
  ])
  const pieces = [left]
  if (texts.card) {
    pieces.push(
      el("div", studio.glass({ width: "380px", padding: "26px 28px" }), [
        el("p", { fontSize: "12px", fontWeight: "600", letterSpacing: "0.08em", color: colors.muted, textTransform: "uppercase", margin: "0" }, [texts.card.heading]),
        ...texts.card.items.flatMap((item, index) => [
          index > 0 ? el("div", { height: "1px", background: colors.border, margin: "16px 0" }) : el("div", { height: "16px" }),
          el("div", { display: "flex", gap: "16px", alignItems: "flex-start" }, [
            el("span", { fontFamily: studio.fonts.mono, color: colors.accentInk, fontSize: "20px", fontWeight: "600", lineHeight: "1.3" }, [item.number]),
            el("div", { minWidth: "0" }, [
              el("p", { fontSize: "17px", fontWeight: "600", margin: "0", lineHeight: "1.35" }, [item.title]),
              item.detail ? el("p", { color: colors.muted, fontSize: "14px", margin: "3px 0 0" }, [item.detail]) : null,
            ]),
          ]),
        ]),
      ]),
    )
  }
  return pieces
}

export interface CaptionTexts {
  /** "3". */
  number: string
  /** "of 8". */
  of: string
  route: string
  /** What travels, in mono; or null for a computed flow. */
  message: string | null
  text: string
  /** A computed flow's protocol and notes, in mono. */
  details: string | null
}

export function captionCard(studio: OverlayStudio, texts: CaptionTexts): HTMLElement {
  const { colors, fonts } = studio
  const clamp = (lines: number): Style => ({
    display: "-webkit-box",
    webkitLineClamp: String(lines),
    webkitBoxOrient: "vertical",
    overflow: "hidden",
  }) as Style
  return el("div", studio.glass({ padding: "20px 28px", display: "flex", gap: "26px", alignItems: "center" }), [
    el(
      "div",
      {
        width: "62px",
        height: "62px",
        flexShrink: "0",
        borderRadius: "16px",
        background: withAlpha(colors.accent, 0.15),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      },
      [
        el("span", { fontSize: "24px", fontWeight: "700", color: colors.accentInk, lineHeight: "1.1" }, [texts.number]),
        el("span", { fontSize: "11px", color: colors.muted }, [texts.of]),
      ],
    ),
    el("div", { flex: "1", minWidth: "0" }, [
      el("p", { fontSize: "15px", color: colors.muted, margin: "0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, [texts.route]),
      texts.message
        ? el("p", { fontFamily: fonts.mono, fontSize: "21px", fontWeight: "600", margin: "4px 0 0", color: colors.accentInk, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, [texts.message])
        : null,
      texts.text ? el("p", { fontSize: "17px", color: colors.secondary, margin: "6px 0 0", ...clamp(2) }, [texts.text]) : null,
      texts.details
        ? el("p", { fontFamily: fonts.mono, fontSize: "13px", color: colors.muted, margin: "4px 0 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, [texts.details])
        : null,
    ]),
  ])
}

export interface RoleTexts {
  heading: string
  body: string
}

/** A callout above (or below) a component, its pointer at `pointerX` (from its left edge). */
export function roleCallout(
  studio: OverlayStudio,
  texts: RoleTexts,
  pointer: { side: "bottom" | "top"; x: number } | null,
): HTMLElement {
  const { colors } = studio
  const border = withAlpha(colors.accent, 0.38)
  const card = el("div", { ...studio.glass({ width: "340px", padding: "14px 18px", borderColor: border }), position: "relative" }, [
    el("p", { fontSize: "12px", fontWeight: "600", color: colors.accentInk, letterSpacing: "0.05em", textTransform: "uppercase", margin: "0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, [texts.heading]),
    el(
      "p",
      { fontSize: "15px", lineHeight: "1.45", color: colors.primary, margin: "6px 0 0", display: "-webkit-box", webkitLineClamp: "4", webkitBoxOrient: "vertical", overflow: "hidden" } as Style,
      [texts.body],
    ),
  ])
  if (pointer) {
    const side = pointer.side === "bottom"
    card.append(
      el("div", {
        position: "absolute",
        left: `${pointer.x - 8}px`,
        [side ? "bottom" : "top"]: "-9px",
        width: "16px",
        height: "16px",
        transform: "rotate(45deg)",
        background: withAlpha(colors.elevated, 0.94),
        [side ? "borderRight" : "borderLeft"]: `1px solid ${border}`,
        [side ? "borderBottom" : "borderTop"]: `1px solid ${border}`,
      } as Style),
    )
  }
  return card
}

/** The chapter chips, top right: done ✓, current, to come. */
export function chapterChips(studio: OverlayStudio, labels: string[], current: number): HTMLElement {
  return el(
    "div",
    { display: "flex", gap: "8px" },
    labels.map((label, index) =>
      studio.chip(index < current ? `${label} ✓` : label, index === current ? "accent" : "muted"),
    ),
  )
}

export function interludeCard(studio: OverlayStudio, kicker: string, name: string): HTMLElement {
  const { colors } = studio
  return el("div", studio.glass({ width: "620px", padding: "30px 36px", textAlign: "center" }), [
    el("p", { fontSize: "13px", fontWeight: "600", letterSpacing: "0.08em", textTransform: "uppercase", color: colors.accentInk, margin: "0" }, [kicker]),
    el("p", { fontSize: "34px", fontWeight: "700", letterSpacing: "-0.01em", lineHeight: "1.15", margin: "10px 0 0" }, [name]),
  ])
}

export interface MetricTexts {
  label: string
  value: string
  previous: string | null
  changed: boolean
}

export function metricTiles(studio: OverlayStudio, metrics: MetricTexts[]): HTMLElement {
  const { colors } = studio
  return el(
    "div",
    { display: "flex", gap: "10px" },
    metrics.map((metric) =>
      el(
        "div",
        studio.glass({ padding: "10px 16px", borderRadius: "14px", ...(metric.changed ? { borderColor: withAlpha(colors.accent, 0.5) } : {}) }),
        [
          el("p", { fontSize: "11px", color: colors.muted, fontWeight: "600", letterSpacing: "0.06em", textTransform: "uppercase", margin: "0", whiteSpace: "nowrap" }, [metric.label]),
          el("p", { fontSize: "20px", fontWeight: "700", margin: "2px 0 0", whiteSpace: "nowrap" }, [
            metric.value,
            metric.previous
              ? el("span", { fontSize: "14px", color: colors.muted, textDecoration: "line-through", fontWeight: "400", marginLeft: "6px" }, [metric.previous])
              : null,
          ]),
        ],
      ),
    ),
  )
}

export interface LessonPanelTexts {
  counter: string
  tag: { label: string; tone: LessonTag }
  title: string
  body: string[]
  keyIdea: { label: string; text: string } | null
  watchOut: { label: string; text: string } | null
  card: { title: string; lines: string[] } | null
}

const TAG_TONES: Record<LessonTag, "accent" | "success" | "warning" | "error"> = {
  brief: "accent",
  problem: "error",
  solution: "success",
  tradeoff: "warning",
  recap: "accent",
}

/** Height of the lesson panel, in frame units (the progress bar sits at its foot). */
export const LESSON_PANEL = { x: 824, y: 28, width: 420, height: 664, padding: 30 }

export function lessonPanel(studio: OverlayStudio, texts: LessonPanelTexts): HTMLElement {
  const { colors, fonts } = studio
  const box = (label: string, text: string, tone: string) =>
    el("div", { marginTop: "18px", padding: "14px 16px", borderRadius: "14px", background: withAlpha(tone, 0.12), border: `1px solid ${withAlpha(tone, 0.25)}` }, [
      el("p", { fontSize: "12px", fontWeight: "700", color: tone === colors.accent ? colors.accentInk : tone, letterSpacing: "0.08em", textTransform: "uppercase", margin: "0" }, [label]),
      el("p", { fontSize: "15px", margin: "6px 0 0", lineHeight: "1.45" }, [text]),
    ])
  return el(
    "div",
    studio.glass({
      height: `${LESSON_PANEL.height}px`,
      padding: `28px ${LESSON_PANEL.padding}px 48px`,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }),
    [
      el("div", { display: "flex", gap: "10px", alignItems: "center" }, [
        el("span", { fontFamily: fonts.mono, fontSize: "13px", color: colors.muted, textTransform: "uppercase" }, [texts.counter]),
        studio.chip(texts.tag.label, TAG_TONES[texts.tag.tone]),
      ]),
      el("h2", { fontSize: "28px", lineHeight: "1.15", fontWeight: "700", margin: "16px 0 0", letterSpacing: "-0.01em" }, [texts.title]),
      ...texts.body.map((paragraph, index) =>
        el("p", { fontSize: "16px", lineHeight: "1.55", color: colors.secondary, margin: `${index === 0 ? 14 : 10}px 0 0` }, [paragraph]),
      ),
      texts.keyIdea ? box(texts.keyIdea.label, texts.keyIdea.text, colors.accent) : null,
      texts.watchOut ? box(texts.watchOut.label, texts.watchOut.text, colors.warning) : null,
      texts.card
        ? el("div", { marginTop: "18px", padding: "12px 14px", borderRadius: "12px", background: withAlpha(colors.primary, 0.05), border: `1px solid ${colors.border}`, fontFamily: fonts.mono, fontSize: "12.5px", lineHeight: "1.55" }, [
            el("p", { margin: "0", color: colors.muted, fontWeight: "600" }, [texts.card.title]),
            ...texts.card.lines.map((line) => el("p", { margin: "0", whiteSpace: "pre", overflow: "hidden", textOverflow: "ellipsis", color: colors.secondary }, [line])),
          ])
        : null,
    ],
  )
}

export interface EndTexts {
  brand: string
  chip: string
  heading: string
  bullets: string[]
  /** What was cut for time, or null. */
  note: string | null
  footer: string
}

export function endCard(studio: OverlayStudio, texts: EndTexts): HTMLElement {
  const { colors } = studio
  return el("div", { width: "520px" }, [
    studio.chip(texts.chip, "success"),
    el("h2", { fontSize: "44px", lineHeight: "1.1", fontWeight: "700", margin: "20px 0 0", letterSpacing: "-0.02em" }, [texts.heading]),
    el(
      "div",
      { marginTop: "26px", display: "flex", flexDirection: "column", gap: "14px", fontSize: "18px", color: colors.secondary, lineHeight: "1.45" },
      texts.bullets.map((bullet) =>
        el("div", { display: "flex", gap: "12px" }, [el("span", { color: colors.success, fontWeight: "700" }, ["✓"]), el("span", {}, [bullet])]),
      ),
    ),
    texts.note ? el("p", { fontSize: "14px", color: colors.muted, margin: "24px 0 0" }, [texts.note]) : null,
  ])
}

export function footerText(studio: OverlayStudio, text: string): HTMLElement {
  return el("div", { color: studio.colors.muted, fontSize: "14px", whiteSpace: "nowrap" }, [text])
}
