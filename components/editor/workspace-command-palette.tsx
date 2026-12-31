"use client"

import {
  Clapperboard,
  Download,
  FileCode2,
  FileText,
  Group,
  Keyboard,
  LayoutTemplate,
  Magnet,
  PackagePlus,
  PenLine,
  GraduationCap,
  Route,
  Share2,
  Shapes,
  Sparkles,
  StickyNote,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { useProjectDesigns } from "@/components/editor/project-designs"
import {
  CommandPalette,
  type CommandPaletteGroup,
  type CommandPaletteItem,
} from "@/components/shell/command-palette"
import {
  useAppCommands,
  useCommandKeywords,
  useProjectCommands,
} from "@/hooks/use-app-commands"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { useOwnedProjects } from "@/hooks/use-owned-projects"
import { setCanvasPreference } from "@/lib/canvas-preferences"
import {
  ALL_ITEMS,
  libraryItemTerms,
  placementOf,
  type ComponentPlacement,
} from "@/lib/component-library"
import { shortcutKeys } from "@/lib/shortcuts"

export interface WorkspacePaletteActions {
  onNewProject: () => void
  onShare: () => void
  onGenerateSpec: () => void
  /** Opens the build pack questionnaire (spec 46). */
  onGenerateBuildPack: () => void
  onOpenAi: () => void
  onOpenTemplates: () => void
  onOpenShortcuts: () => void
  onExport: () => void
  /** Plays a request path (spec 47). */
  onPlay: () => void
  /** Whether there is a flow to play now; the action is left out otherwise. */
  canPlay: boolean
  /** Starts the lesson (spec 47a). */
  onLesson: () => void
  /** Whether the canvas has a lesson now; the action is left out otherwise. */
  canLesson: boolean
  /** Opens the animated export (spec 47). */
  onExportAnimation: () => void
  onPlaceComponent: (placement: ComponentPlacement) => void
  onPlaceZone: () => void
  onPlaceNote: () => void
  /** Sends the typed text to the AI sidebar. */
  onAsk: (text: string) => void
}

interface WorkspaceCommandPaletteProps extends WorkspacePaletteActions {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The open project, left out of "Navigate". */
  projectId: string
}

/**
 * The workspace's command palette (spec 43): Actions (with "Design this
 * component" and "Design all components", spec 53), Insert (every catalog
 * component and technology, a zone, a note), Navigate (recent projects) and
 * Ask Ghost AI.
 */
export function WorkspaceCommandPalette({
  open,
  onOpenChange,
  projectId,
  ...actions
}: WorkspaceCommandPaletteProps) {
  const t = useTranslations("commandPalette")
  const tKinds = useTranslations("canvas.components.kinds")
  const keywords = useCommandKeywords()
  const { style, snap } = useCanvasPreferences()
  const appCommands = useAppCommands({ onNewProject: actions.onNewProject })
  const projects = useOwnedProjects(open)
  const projectCommands = useProjectCommands(projects, projectId)
  const designs = useProjectDesigns()
  // "Design this component" needs one selected component that can be designed.
  const selectedDesignable =
    designs?.selectedComponentId &&
    designs.designable.some((component) => component.id === designs.selectedComponentId)
      ? designs.selectedComponentId
      : null
  const designItems: CommandPaletteItem[] =
    !designs || designs.run.isRunning
      ? []
      : [
          ...(selectedDesignable
            ? [
                {
                  id: "action:design-component",
                  label: t("actions.designComponent"),
                  keywords: keywords("designComponent"),
                  icon: <FileCode2 className="size-4" />,
                  onSelect: () => designs.design({ mode: "all", nodeIds: [selectedDesignable] }),
                },
              ]
            : []),
          ...(designs.designable.length > 0
            ? [
                {
                  id: "action:design-all",
                  label: t("actions.designAll"),
                  keywords: keywords("designAll"),
                  icon: <FileCode2 className="size-4" />,
                  onSelect: designs.openDialog,
                },
              ]
            : []),
        ]

  const insertItems: CommandPaletteItem[] = ALL_ITEMS.map((item) => {
    const kindName = tKinds(item.kind.id)
    return {
      id: `insert:${item.id}`,
      label: item.type === "tech" ? item.tech.name : kindName,
      hint: item.type === "tech" ? kindName : undefined,
      keywords: libraryItemTerms(item),
      icon: (
        <ComponentIcon
          kind={item.kind.id}
          tech={item.type === "tech" ? item.tech.id : undefined}
        />
      ),
      onSelect: () => actions.onPlaceComponent(placementOf(item)),
    }
  })

  const nextStyle = style === "sketch" ? "clean" : "sketch"
  const groups: CommandPaletteGroup[] = [
    {
      id: "actions",
      heading: t("groups.actions"),
      items: [
        {
          id: "action:ask-ai",
          label: t("actions.openAi"),
          keywords: keywords("openAi"),
          icon: <Sparkles className="size-4" />,
          shortcut: shortcutKeys("toggleAi"),
          onSelect: actions.onOpenAi,
        },
        {
          id: "action:share",
          label: t("actions.share"),
          keywords: keywords("share"),
          icon: <Share2 className="size-4" />,
          onSelect: actions.onShare,
        },
        {
          id: "action:spec",
          label: t("actions.generateSpec"),
          keywords: keywords("generateSpec"),
          icon: <FileText className="size-4" />,
          onSelect: actions.onGenerateSpec,
        },
        {
          id: "action:build-pack",
          label: t("actions.generateBuildPack"),
          keywords: keywords("generateBuildPack"),
          icon: <PackagePlus className="size-4" />,
          onSelect: actions.onGenerateBuildPack,
        },
        ...designItems,
        {
          id: "action:templates",
          label: t("actions.templates"),
          keywords: keywords("templates"),
          icon: <LayoutTemplate className="size-4" />,
          onSelect: actions.onOpenTemplates,
        },
        {
          id: "action:canvas-style",
          label: nextStyle === "clean" ? t("actions.styleClean") : t("actions.styleSketch"),
          keywords: keywords("canvasStyle"),
          icon: nextStyle === "clean" ? <Shapes className="size-4" /> : <PenLine className="size-4" />,
          onSelect: () => setCanvasPreference("style", nextStyle),
        },
        {
          id: "action:snap",
          label: snap ? t("actions.snapOff") : t("actions.snapOn"),
          keywords: keywords("snapToGrid"),
          icon: <Magnet className="size-4" />,
          shortcut: shortcutKeys("snapToGrid"),
          onSelect: () => setCanvasPreference("snap", !snap),
        },
        {
          id: "action:export",
          label: t("actions.exportImage"),
          keywords: keywords("exportImage"),
          icon: <Download className="size-4" />,
          onSelect: actions.onExport,
        },
        ...(actions.canLesson
          ? [
              {
                id: "action:lesson",
                label: t("actions.lesson"),
                keywords: keywords("lesson"),
                icon: <GraduationCap className="size-4" />,
                shortcut: shortcutKeys("lesson"),
                onSelect: actions.onLesson,
              },
            ]
          : []),
        ...(actions.canPlay
          ? [
              {
                id: "action:play",
                label: t("actions.play"),
                keywords: keywords("play"),
                icon: <Route className="size-4" />,
                onSelect: actions.onPlay,
              },
            ]
          : []),
        {
          id: "action:export-animation",
          label: t("actions.exportAnimation"),
          keywords: keywords("exportAnimation"),
          icon: <Clapperboard className="size-4" />,
          onSelect: actions.onExportAnimation,
        },
        {
          id: "action:shortcuts",
          label: t("actions.shortcuts"),
          keywords: keywords("shortcuts"),
          icon: <Keyboard className="size-4" />,
          shortcut: shortcutKeys("shortcuts"),
          onSelect: actions.onOpenShortcuts,
        },
        ...appCommands,
      ],
    },
    {
      id: "insert",
      heading: t("groups.insert"),
      items: [
        {
          id: "insert:zone",
          label: t("insert.zone"),
          keywords: keywords("zone"),
          icon: <Group className="size-4" />,
          onSelect: actions.onPlaceZone,
        },
        {
          id: "insert:note",
          label: t("insert.note"),
          keywords: keywords("note"),
          icon: <StickyNote className="size-4" />,
          onSelect: actions.onPlaceNote,
        },
        ...insertItems,
      ],
    },
    { id: "navigate", heading: t("groups.navigate"), items: projectCommands },
  ]

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      groups={groups}
      onAsk={actions.onAsk}
    />
  )
}
