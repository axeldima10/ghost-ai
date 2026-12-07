"use client"

import { Search } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { CommandPalette, type CommandPaletteGroup } from "@/components/shell/command-palette"
import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import { useAppCommands, useProjectCommands } from "@/hooks/use-app-commands"
import { usePromptProject } from "@/hooks/use-prompt-project"
import { shortcutKeys } from "@/lib/shortcuts"
import type { ProjectSummary } from "@/types/project"

interface HomeCommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: readonly ProjectSummary[]
  onNewProject: () => void
}

/**
 * The projects home's command palette (spec 43): Actions (new project,
 * theme, language), Navigate (recent projects) and Ask Ghost AI, which
 * creates a project from the text and sends it to the AI, like the
 * "Describe a system" box.
 */
export function HomeCommandPalette({
  open,
  onOpenChange,
  projects,
  onNewProject,
}: HomeCommandPaletteProps) {
  const t = useTranslations("commandPalette")
  const appCommands = useAppCommands({ onNewProject })
  const projectCommands = useProjectCommands(projects)
  const promptProject = usePromptProject()
  const { requireConnection } = useAiConnection()

  const groups: CommandPaletteGroup[] = [
    { id: "actions", heading: t("groups.actions"), items: appCommands },
    { id: "navigate", heading: t("groups.navigate"), items: projectCommands },
  ]

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      groups={groups}
      // Without an AI connection, the settings dialog opens first (spec 45).
      onAsk={(text) => requireConnection(() => void promptProject.create(text))}
    />
  )
}

/** Navbar button that opens the palette, with its shortcut. */
export function CommandPaletteButton({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("commandPalette")
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("open")}
      aria-keyshortcuts="Control+K Meta+K"
      className="flex h-9 items-center gap-2 rounded-xl border border-surface-border px-2.5 text-sm text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Search className="size-4" />
      <span className="max-sm:hidden">{t("search")}</span>
      <ShortcutKeys keys={shortcutKeys("commandPalette")} className="max-sm:hidden" />
    </button>
  )
}
