import type { CSSProperties } from "react"

import { logoColors } from "@/lib/brand-colors"
import { componentKindOf } from "@/lib/system-components"
import { technologyOf } from "@/lib/technologies"
import { cn } from "@/lib/utils"
import type { ComponentKind } from "@/types/canvas"

export interface ComponentIconProps {
  kind: ComponentKind
  /** A stored `tech`; its logo replaces the kind icon when it has one. */
  tech?: string
  /**
   * Draw a logo in its brand color, adjusted per theme so it reads on the
   * node fills (since 37a). Otherwise it takes the current text color.
   */
  brand?: boolean
  className?: string
}

/**
 * The icon of a component: the technology's logo when it has one (in its
 * brand color, or monochrome in the current text color), otherwise the
 * kind's Lucide icon. Decorative: the name is always shown next to it.
 */
export function ComponentIcon({ kind, tech, brand = false, className }: ComponentIconProps) {
  const logo = technologyOf(tech)?.logo
  if (logo) {
    const colors = brand ? logoColors(logo.hex) : null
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
  const Icon = componentKindOf(kind).icon
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />
}
