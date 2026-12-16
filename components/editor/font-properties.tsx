"use client"

import { useTranslations } from "next-intl"

import { PropertySection, SegmentedControl, type SegmentOption } from "@/components/editor/property-controls"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import type { SelectionActions } from "@/hooks/use-selection-actions"
import { FONT_CLASS, resolvedFont } from "@/lib/canvas-fonts"
import { sharedValue } from "@/lib/selection-edits"
import { cn } from "@/lib/utils"
import { CANVAS_FONTS, type CanvasEdge, type CanvasFont, type CanvasNode } from "@/types/canvas"

/**
 * The font row of the properties panel (spec 50): hand-drawn, normal and
 * code, each shown as "Aa" in its own font, for every selected item that
 * has text. An item without a font shows its canvas style's; a selection
 * with several fonts checks nothing.
 */
export function FontProperties({
  nodes,
  edges,
  actions,
}: {
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  actions: SelectionActions
}) {
  const t = useTranslations("canvas.properties")
  const { style } = useCanvasPreferences()
  const fonts = [
    ...nodes.map((node) => resolvedFont(node.data.font, style)),
    ...edges.map((edge) => resolvedFont(edge.data?.font, style)),
  ]
  const value = sharedValue(fonts, (font) => font)
  const options: SegmentOption<CanvasFont>[] = CANVAS_FONTS.map((font) => ({
    value: font,
    label: t(`fonts.${font}`),
    icon: (
      <span aria-hidden className={cn("text-sm leading-none", FONT_CLASS[font])}>
        Aa
      </span>
    ),
  }))
  return (
    <PropertySection title={t("sections.font")}>
      <SegmentedControl label={t("sections.font")} options={options} value={value} onChange={actions.setFont} />
    </PropertySection>
  )
}
