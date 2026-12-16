import type { CSSProperties } from "react"

import { KindIcon } from "@/components/editor/kind-icons"
import { logoColors } from "@/lib/brand-colors"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import { nodePalette } from "@/lib/node-colors"
import { componentKindOf } from "@/lib/system-components"
import { technologyOf } from "@/lib/technologies"
import { cn } from "@/lib/utils"
import type { ComponentKind } from "@/types/canvas"

export interface ComponentIconProps {
  kind: ComponentKind
  /** A stored `tech`: its icon replaces the kind's when it has one. */
  tech?: string
  /**
   * `color` (Clean style, panels): full-color logos and two-tone kind icons.
   * `mono` (Sketch style): monochrome logos in the text color and outline
   * kind icons, to match the hand-drawn look. Cloud services keep their
   * official icon in both.
   */
  variant?: "color" | "mono"
  /** Outline color of the kind icon (a palette stroke); the kind's category color otherwise. */
  ink?: string
  className?: string
}

/**
 * The icon of a component (spec 48): a cloud service's official icon, a
 * technology's full-color logo (SVG Logos) or its simple-icons glyph in its
 * theme-adjusted brand color, else the kind's illustrated icon. Decorative:
 * the name is always shown next to it.
 */
export function ComponentIcon({ kind, tech, variant = "color", ink, className }: ComponentIconProps) {
  const technology = technologyOf(tech)
  const full = technology ? TECH_ICONS[technology.id] : undefined
  const mono = variant === "mono"
  if (full && (!mono || technology?.provider)) {
    return (
      <svg
        aria-hidden
        viewBox={full.viewBox}
        data-tech-icon={technology?.id}
        className={cn(
          "size-4 shrink-0",
          // Too dark for the dark node fills: a small light badge there.
          full.badge && "rounded-[4px] bg-(--logo-badge) dark:p-0.5",
          className,
        )}
        // Generated at build time from vetted sources, sanitized and
        // prefixed by `scripts/generate-tech-icons.ts`.
        dangerouslySetInnerHTML={{ __html: full.body }}
      />
    )
  }
  const logo = technology?.logo
  if (logo) {
    const colors = mono ? null : logoColors(logo.hex)
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="currentColor"
        data-brand={colors ? "" : undefined}
        className={cn(
          "size-4 shrink-0",
          colors && "text-(--logo-light) dark:text-(--logo-dark)",
          className,
        )}
        style={
          colors
            ? ({ "--logo-light": colors.light, "--logo-dark": colors.dark } as CSSProperties)
            : undefined
        }
      >
        <path d={logo.path} />
      </svg>
    )
  }
  return (
    <KindIcon
      kind={kind}
      outline={mono}
      ink={mono ? undefined : (ink ?? nodePalette(componentKindOf(kind).color).stroke)}
      className={className}
    />
  )
}
