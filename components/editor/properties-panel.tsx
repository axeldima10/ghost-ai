"use client"

import { useState } from "react"

import { useTranslations } from "next-intl"

import { DesignProperties, hasDesignSection } from "@/components/editor/design-properties"
import { useProjectDesigns } from "@/components/editor/project-designs"
import { EdgeProperties } from "@/components/editor/edge-properties"
import { FontProperties } from "@/components/editor/font-properties"
import {
  NoteProperties,
  TextProperties,
  ZoneProperties,
} from "@/components/editor/layout-properties"
import { NodeProperties } from "@/components/editor/node-properties"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { CanvasSelection } from "@/hooks/use-canvas-selection"
import type { SelectionActions } from "@/hooks/use-selection-actions"
import { isComponentNode, isNoteNode, isTextNode, isZoneNode } from "@/lib/canvas-nodes"
import { cn } from "@/lib/utils"

interface PropertiesPanelProps {
  selection: CanvasSelection
  actions: SelectionActions
  /** The library panel holds the same spot: move beside it while it is open. */
  isLibraryOpen: boolean
}

function isEmpty(selection: CanvasSelection): boolean {
  return selection.nodes.length === 0 && selection.edges.length === 0
}

/**
 * The contextual properties panel (spec 39), Excalidraw-style: a glass
 * island on the left under the top-left menu that slides in while something
 * is selected and away when nothing is. It shows a section per kind of
 * item selected: components, zones, notes and free text (spec 40), and
 * connections. It never takes the focus: it is in the tab
 * order, and mouse presses on its buttons leave the focus on the canvas.
 * `nokey` keeps React Flow's keys (Delete, arrows) away from its fields.
 */
export function PropertiesPanel({ selection, actions, isLibraryOpen }: PropertiesPanelProps) {
  const t = useTranslations("canvas.properties")
  const isOpen = !isEmpty(selection)
  const hasDesigns = useProjectDesigns() !== null
  // Keep the last selection on screen while the panel slides away.
  const [shown, setShown] = useState(selection)
  if (isOpen && shown !== selection) setShown(selection)

  const { nodes, edges } = isOpen ? selection : shown
  const count = nodes.length + edges.length
  const components = nodes.filter(isComponentNode)
  const zones = nodes.filter(isZoneNode)
  const notes = nodes.filter(isNoteNode)
  const texts = nodes.filter(isTextNode)
  const single = nodes[0]
  const summary =
    count > 1
      ? t("summary.many", { count })
      : !single
        ? t("summary.edge")
        : isZoneNode(single)
          ? t("summary.zone")
          : isNoteNode(single)
            ? t("summary.note")
            : isTextNode(single)
              ? t("summary.text")
              : t("summary.node")
  const sections = [
    components.length > 0 && <NodeProperties key="nodes" nodes={components} actions={actions} />,
    // Low-level design (spec 53): one component at a time.
    hasDesigns && count === 1 && components.length === 1 && hasDesignSection(components[0]) && <DesignProperties key="design" node={components[0]} />,
    zones.length > 0 && <ZoneProperties key="zones" zones={zones} actions={actions} />,
    notes.length > 0 && <NoteProperties key="notes" notes={notes} actions={actions} />,
    texts.length > 0 && <TextProperties key="texts" actions={actions} />,
    edges.length > 0 && <EdgeProperties key="edges" edges={edges} actions={actions} />,
    <FontProperties key="font" nodes={nodes} edges={edges} actions={actions} />,
  ].filter(Boolean)

  return (
    <aside
      aria-label={t("title")}
      inert={!isOpen}
      className={cn(
        "glass nokey absolute top-[4.5rem] z-30 flex max-h-[calc(100%-13rem)] w-64 max-w-[calc(100%-1.5rem)] flex-col rounded-2xl transition-[translate,opacity,visibility,left] duration-(--duration-slow) ease-out-expo",
        // Beside the library panel (w-72 at left-3) on md+; hidden under it below.
        isLibraryOpen ? "left-3 max-md:hidden md:left-[19.5rem]" : "left-3",
        isOpen ? "visible translate-x-0 opacity-100" : "invisible -translate-x-4 opacity-0",
      )}
    >
      <header className="px-4 pt-3 pb-2">
        <h2 className="text-sm font-medium text-copy-primary">{summary}</h2>
      </header>
      <TooltipProvider delay={400}>
        <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-3">
          {sections.map((section, index) => (
            <div key={index} className="contents">
              {index > 0 ? <hr className="border-surface-border" /> : null}
              {section}
            </div>
          ))}
        </div>
      </TooltipProvider>
    </aside>
  )
}
