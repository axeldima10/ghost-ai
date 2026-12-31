import { Fragment, isValidElement, type ReactNode } from "react"

import { KIND_ICON_DRAWINGS } from "@/components/editor/kind-icons"
import { logoColors } from "@/lib/brand-colors"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import { technologyOf } from "@/lib/technologies"
import { fade, type SceneNode, type VideoColors, type VideoTheme } from "@/lib/video/types"

/**
 * A component's icon as an SVG file (spec 49), for the video renderer: the
 * same choice as `ComponentIcon`, with every color resolved, since an image
 * sees neither the page's CSS nor its variables.
 */

/** The look of the `ki-*` classes (`app/globals.css`), as attributes. */
function kindClasses(ink: string, highlight: string, outline: boolean): Record<string, string> {
  const line = `stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`
  return {
    "ki-o": `${line} fill="none"`,
    "ki-t": `${line} fill="${outline ? "none" : fade(ink, 0.22)}"`,
    "ki-h": `${line} fill="${outline ? "none" : highlight}"`,
    "ki-f": `fill="${ink}"`,
  }
}

function markup(node: ReactNode, classes: Record<string, string>): string {
  if (Array.isArray(node)) return node.map((child) => markup(child, classes)).join("")
  if (!isValidElement<Record<string, unknown> & { children?: ReactNode }>(node)) return ""
  const { children, className, ...attributes } = node.props
  if (node.type === Fragment) return markup(children, classes)
  if (typeof node.type === "function") {
    return markup((node.type as (props: unknown) => ReactNode)(node.props), classes)
  }
  const look = typeof className === "string" ? className.split(" ").map((name) => classes[name] ?? "") : []
  const own = Object.entries(attributes).map(
    ([name, value]) => `${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}="${String(value)}"`,
  )
  return `<${String(node.type)} ${[...own, ...look].join(" ")}>${markup(children, classes)}</${String(node.type)}>`
}

const file = (viewBox: string, body: string, attributes = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="96" height="96" viewBox="${viewBox}" ${attributes}>${body}</svg>`

export function videoIconSvg(node: SceneNode, colors: VideoColors, theme: VideoTheme): string | null {
  if (!node.kind) return null
  const technology = technologyOf(node.tech ?? undefined)
  const full = technology ? TECH_ICONS[technology.id] : undefined
  if (full) {
    if (!full.badge || !colors.dark) return file(full.viewBox, full.body)
    // Too dark for the dark fills: on a small light badge.
    const logo = `<svg x="6" y="6" width="36" height="36" viewBox="${full.viewBox}">${full.body}</svg>`
    return file("0 0 48 48", `<rect width="48" height="48" rx="10" fill="${colors.logoBadge}"/>${logo}`)
  }
  if (technology?.logo) {
    const brand = logoColors(technology.logo.hex)
    return file("0 0 24 24", `<path d="${technology.logo.path}"/>`, `fill="${colors.dark ? brand.dark : brand.light}"`)
  }
  const palette = colors.nodes[node.color]
  const sketch = theme === "sketch"
  const classes = kindClasses(sketch ? palette.text : palette.stroke, colors.base, sketch)
  return file("0 0 48 48", markup(KIND_ICON_DRAWINGS[node.kind], classes))
}
