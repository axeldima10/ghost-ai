import type { ReactNode } from "react"

import { ComponentIcon } from "@/components/editor/component-icon"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import { technologyOf } from "@/lib/technologies"
import type { ComponentNode } from "@/types/canvas"

/** A component's icon inside a preview tile, drawn in a 16 × 16 box. */
export function previewIcon(node: ComponentNode): ReactNode {
  const { kind, tech } = node.data
  if (!kind) return null
  const technology = technologyOf(tech)
  return (
    <>
      {technology && TECH_ICONS[technology.id]?.badge && (
        <rect x={-1.5} y={-1.5} width={19} height={19} rx={4} className="fill-(--logo-badge)" />
      )}
      {/* A nested <svg> ignores its CSS size and fills its viewport: give it one. */}
      <svg width={16} height={16}>
        <ComponentIcon kind={kind} tech={tech} />
      </svg>
    </>
  )
}
