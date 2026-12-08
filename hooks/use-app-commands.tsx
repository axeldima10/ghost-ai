"use client"

import { FolderOpen, KeyRound, Languages, Moon, Plus, Sun } from "lucide-react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"

import { useOptionalAiConnection } from "@/components/shell/ai-connection-provider"
import type { CommandPaletteItem } from "@/components/shell/command-palette"
import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { useTheme } from "@/hooks/use-theme"
import { workspacePath } from "@/lib/editor-routes"
import { LOCALE_SWITCH_LABELS, LOCALES } from "@/lib/i18n/config"
import { setThemePreference } from "@/lib/theme"
import type { ProjectSummary } from "@/types/project"

/** The search words of a palette action, in both languages (`commandPalette.keywords`). */
export function useCommandKeywords() {
  const t = useTranslations("commandPalette.keywords")
  return (id: Parameters<typeof t>[0]) => t(id).split(" ")
}

/**
 * Palette actions shared by the home and the workspace (spec 43): new
 * project, AI settings (spec 45), switch theme (light ↔ dark) and switch
 * language.
 */
export function useAppCommands({ onNewProject }: { onNewProject: () => void }): CommandPaletteItem[] {
  const t = useTranslations("commandPalette.actions")
  const keywords = useCommandKeywords()
  const { resolved } = useTheme()
  const locale = useLocale()
  const { switchLocale } = useSwitchLocale()
  const nextTheme = resolved === "dark" ? "light" : "dark"
  const aiConnection = useOptionalAiConnection()

  return [
    {
      id: "action:new-project",
      label: t("newProject"),
      keywords: keywords("newProject"),
      icon: <Plus className="size-4" />,
      onSelect: onNewProject,
    },
    ...(aiConnection
      ? [
          {
            id: "action:ai-settings",
            label: t("aiSettings"),
            keywords: keywords("aiSettings"),
            icon: <KeyRound className="size-4" />,
            onSelect: aiConnection.openSettings,
          },
        ]
      : []),
    {
      id: "action:theme",
      label: nextTheme === "dark" ? t("themeDark") : t("themeLight"),
      keywords: keywords("theme"),
      icon: nextTheme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />,
      onSelect: () => setThemePreference(nextTheme),
    },
    ...LOCALES.filter((other) => other !== locale).map((other) => ({
      id: `action:language-${other}`,
      // Written in that language, like the user menu.
      label: LOCALE_SWITCH_LABELS[other],
      keywords: keywords("language"),
      icon: <Languages className="size-4" />,
      onSelect: () => switchLocale(other),
    })),
  ]
}

/** "Navigate" rows: recent projects, most recently changed first. */
export function useProjectCommands(
  projects: readonly ProjectSummary[],
  currentProjectId?: string,
): CommandPaletteItem[] {
  const router = useRouter()
  return [...projects]
    .filter((project) => project.id !== currentProjectId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8)
    .map((project) => ({
      id: `project:${project.id}`,
      label: project.name,
      icon: <FolderOpen className="size-4" />,
      onSelect: () => router.push(workspacePath(project.id)),
    }))
}
