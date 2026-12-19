"use client"

import { useEffect, useRef, useState, type KeyboardEvent } from "react"

import { useStatus } from "@liveblocks/react"
import {
  ArrowLeft,
  Ban,
  Command,
  Download,
  Grid3x3,
  Grip,
  Languages,
  LayoutTemplate,
  Magnet,
  Menu,
  Monitor,
  Moon,
  PenLine,
  Clapperboard,
  Pencil,
  GraduationCap,
  Route,
  Shapes,
  Sun,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"

import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { useProjectRename } from "@/hooks/use-project-rename"
import { useSwitchLocale } from "@/hooks/use-switch-locale"
import { useTheme } from "@/hooks/use-theme"
import {
  CANVAS_GRIDS,
  CANVAS_STYLES,
  DEFAULT_FONT_CHOICES,
  isCanvasGrid,
  isCanvasStyle,
  isDefaultFontChoice,
  setCanvasPreference,
  type CanvasGrid,
  type CanvasStyle,
} from "@/lib/canvas-preferences"
import { FONT_CLASS } from "@/lib/canvas-fonts"
import { EDITOR_HOME_PATH } from "@/lib/editor-routes"
import { LOCALE_LABELS, LOCALES } from "@/lib/i18n/config"
import { shortcutKeys } from "@/lib/shortcuts"
import {
  isThemePreference,
  setThemePreference,
  THEME_PREFERENCES,
  type ThemePreference,
} from "@/lib/theme"
import { cn } from "@/lib/utils"
import type { ProjectSummary } from "@/types/project"

const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const satisfies Record<
  ThemePreference,
  unknown
>

const CANVAS_STYLE_ICONS = { sketch: PenLine, clean: Shapes } as const satisfies Record<
  CanvasStyle,
  unknown
>

const CANVAS_GRID_ICONS = { dots: Grip, lines: Grid3x3, none: Ban } as const satisfies Record<
  CanvasGrid,
  unknown
>

const menuItemClass = "gap-2 rounded-lg px-2 py-1.5"

interface WorkspaceTitleIslandProps {
  project: ProjectSummary
  /** Only the owner can rename. */
  isOwner: boolean
  /** Null until the canvas has loaded. */
  saveStatus: SaveStatus | null
  onSaveNow: () => void
  onOpenTemplates: () => void
  /** Opens the command palette (spec 43). */
  onOpenPalette: () => void
  /** Opens the image export (spec 43). */
  onExport: () => void
  /** Plays a request path (spec 47). */
  onPlay: () => void
  /** Whether there is a flow to play now. */
  canPlay: boolean
  /** Starts the lesson (spec 47a). */
  onLesson: () => void
  /** Whether the canvas has a lesson now. */
  canLesson: boolean
  /** Opens the animated export (spec 47). */
  onExportAnimation: () => void
  className?: string
}

/**
 * Top-left island: the menu (back to projects, rename, templates, command
 * palette, export image, canvas style, grid and snap to grid (this user's
 * view only, never synced), theme, app language),
 * the project name (click to rename inline, owner only) and the save status
 * as a dot and a word. Renders inside the Liveblocks room (connection state).
 */
export function WorkspaceTitleIsland({
  project,
  isOwner,
  saveStatus,
  onSaveNow,
  onOpenTemplates,
  onOpenPalette,
  onExport,
  onPlay,
  canPlay,
  onLesson,
  canLesson,
  onExportAnimation,
  className,
}: WorkspaceTitleIslandProps) {
  const t = useTranslations("editor.workspace")
  const tTheme = useTranslations("common.theme")
  const tCommon = useTranslations("common")
  const locale = useLocale()
  const { switchLocale } = useSwitchLocale()
  const router = useRouter()
  const { preference } = useTheme()
  const canvasPreferences = useCanvasPreferences()
  const renameRequested = useRef(false)

  const renamer = useProjectRename(project.id)
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(project.name)
  const inputRef = useRef<HTMLInputElement>(null)
  // The new name shows at once; the server refresh then confirms it.
  const [renamedTo, setRenamedTo] = useState<string | null>(null)
  const [seenName, setSeenName] = useState(project.name)
  if (project.name !== seenName) {
    setSeenName(project.name)
    setRenamedTo(null)
  }
  const name = renamedTo ?? project.name

  useEffect(() => {
    if (!isEditing) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [isEditing])

  function startEditing() {
    if (!isOwner) return
    setDraft(name)
    renamer.clearFailure()
    setIsEditing(true)
  }

  function cancelEditing() {
    renamer.clearFailure()
    setIsEditing(false)
  }

  async function commit() {
    if (renamer.isSaving) return
    const next = draft.trim()
    if (next === name) {
      cancelEditing()
      return
    }
    if (await renamer.rename(next)) {
      setRenamedTo(next)
      setIsEditing(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault()
      void commit()
    } else if (event.key === "Escape") {
      event.preventDefault()
      cancelEditing()
    }
  }

  return (
    <div className={cn("relative", className)}>
      <div className="glass island-enter flex h-12 min-w-0 items-center gap-1 rounded-2xl p-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("menu.open")}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-subtle"
          >
            <Menu className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={8}
            // After "Rename", focus goes to the name field, not back here.
            finalFocus={() => {
              const keep = !renameRequested.current
              renameRequested.current = false
              return keep
            }}
            className="glass-strong bg-glass-strong w-auto min-w-52 rounded-xl p-1 shadow-glass ring-0"
          >
            <DropdownMenuItem
              onClick={() => router.push(EDITOR_HOME_PATH)}
              className={menuItemClass}
            >
              <ArrowLeft />
              {t("menu.backToProjects")}
            </DropdownMenuItem>
            {isOwner && (
              <DropdownMenuItem
                onClick={() => {
                  renameRequested.current = true
                  startEditing()
                }}
                className={menuItemClass}
              >
                <Pencil />
                {t("menu.rename")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onOpenTemplates} className={menuItemClass}>
              <LayoutTemplate />
              {t("menu.templates")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenPalette} className={menuItemClass}>
              <Command />
              {t("menu.commandPalette")}
              <ShortcutKeys keys={shortcutKeys("commandPalette")} className="ml-auto pl-4" />
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onLesson} disabled={!canLesson} className={menuItemClass}>
              <GraduationCap />
              {t("menu.lesson")}
              <ShortcutKeys keys={shortcutKeys("lesson")} className="ml-auto pl-4" />
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onPlay} disabled={!canPlay} className={menuItemClass}>
              <Route />
              {t("menu.play")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExport} className={menuItemClass}>
              <Download />
              {t("menu.exportImage")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExportAnimation} className={menuItemClass}>
              <Clapperboard />
              {t("menu.exportAnimation")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="kicker px-2 py-1">
                {t("menu.canvasStyle.label")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={canvasPreferences.style}
                onValueChange={(value) => {
                  if (isCanvasStyle(value)) setCanvasPreference("style", value)
                }}
              >
                {CANVAS_STYLES.map((option) => {
                  const Icon = CANVAS_STYLE_ICONS[option]
                  return (
                    <DropdownMenuRadioItem
                      key={option}
                      value={option}
                      className={menuItemClass}
                    >
                      <Icon />
                      {t(`menu.canvasStyle.${option}`)}
                    </DropdownMenuRadioItem>
                  )
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="kicker px-2 py-1">
                {t("menu.defaultFont.label")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={canvasPreferences.font}
                onValueChange={(value) => {
                  if (isDefaultFontChoice(value)) setCanvasPreference("font", value)
                }}
              >
                {DEFAULT_FONT_CHOICES.map((option) => (
                  <DropdownMenuRadioItem key={option} value={option} className={menuItemClass}>
                    <span
                      aria-hidden
                      className={cn(
                        "w-4 text-center text-xs leading-none",
                        option === "auto" ? "text-copy-muted" : FONT_CLASS[option],
                      )}
                    >
                      Aa
                    </span>
                    {t(`menu.defaultFont.${option}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="kicker px-2 py-1">
                {t("menu.grid.label")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={canvasPreferences.grid}
                onValueChange={(value) => {
                  if (isCanvasGrid(value)) setCanvasPreference("grid", value)
                }}
              >
                {CANVAS_GRIDS.map((option) => {
                  const Icon = CANVAS_GRID_ICONS[option]
                  return (
                    <DropdownMenuRadioItem
                      key={option}
                      value={option}
                      className={menuItemClass}
                    >
                      <Icon />
                      {t(`menu.grid.${option}`)}
                    </DropdownMenuRadioItem>
                  )
                })}
              </DropdownMenuRadioGroup>
              <DropdownMenuCheckboxItem
                checked={canvasPreferences.snap}
                onCheckedChange={(checked) => setCanvasPreference("snap", checked)}
                className={cn(menuItemClass, "pr-8")}
              >
                <Magnet />
                {t("menu.snapToGrid")}
              </DropdownMenuCheckboxItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="kicker px-2 py-1">
                {tTheme("label")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={preference}
                onValueChange={(value) => {
                  if (isThemePreference(value)) setThemePreference(value)
                }}
              >
                {THEME_PREFERENCES.map((option) => {
                  const Icon = THEME_ICONS[option]
                  return (
                    <DropdownMenuRadioItem
                      key={option}
                      value={option}
                      className={menuItemClass}
                    >
                      <Icon />
                      {tTheme(option)}
                    </DropdownMenuRadioItem>
                  )
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="kicker px-2 py-1">
                {tCommon("language")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={locale}
                onValueChange={(value) => {
                  const next = LOCALES.find((option) => option === value)
                  if (next && next !== locale) switchLocale(next)
                }}
              >
                {LOCALES.map((option) => (
                  <DropdownMenuRadioItem
                    key={option}
                    value={option}
                    lang={option}
                    className={menuItemClass}
                  >
                    <Languages />
                    {LOCALE_LABELS[option]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <h1 className="flex min-w-0 items-center">
          {isEditing ? (
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                renamer.clearFailure()
              }}
              onKeyDown={handleKeyDown}
              onBlur={() => void commit()}
              disabled={renamer.isSaving}
              maxLength={120}
              aria-label={t("title.inputLabel")}
              aria-invalid={renamer.failure !== null}
              aria-describedby={renamer.failure ? "project-rename-error" : undefined}
              className="h-8 w-48 max-w-full min-w-0 rounded-lg border border-surface-border-subtle bg-elevated px-2 text-sm font-medium text-copy-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-error"
            />
          ) : isOwner ? (
            <button
              type="button"
              onClick={startEditing}
              title={t("title.renameHint")}
              className="min-w-0 truncate rounded-lg px-2 py-1 text-sm font-medium text-copy-primary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {name}
            </button>
          ) : (
            <span className="min-w-0 truncate px-2 text-sm font-medium text-copy-primary">
              {name}
            </span>
          )}
        </h1>

        {saveStatus !== null && (
          <SaveIndicator status={saveStatus} onSaveNow={onSaveNow} />
        )}
      </div>

      {isEditing && renamer.failure && (
        <p
          id="project-rename-error"
          role="alert"
          className="glass-strong absolute top-full left-0 mt-2 max-w-72 rounded-xl px-3 py-2 text-xs text-error shadow-glass"
        >
          {t(`title.errors.${renamer.failure}`)}
        </p>
      )}
    </div>
  )
}

type SaveDisplay = "saved" | "saving" | "offline" | "error"

const DOT_CLASSES: Record<SaveDisplay, string> = {
  saved: "bg-success",
  saving: "bg-brand animate-pulse",
  offline: "bg-warning",
  error: "bg-error",
}

/**
 * The save status as a small dot and a word ("Saved" / "Saving…" /
 * "Offline"; "Not saved" when a save failed). Clicking saves now. The word
 * is hidden on narrow islands (the dot and the label stay).
 */
function SaveIndicator({
  status,
  onSaveNow,
}: {
  status: SaveStatus
  onSaveNow: () => void
}) {
  const t = useTranslations("editor.save")
  const connection = useStatus()
  const isOffline = connection === "reconnecting" || connection === "disconnected"
  const display: SaveDisplay = isOffline
    ? "offline"
    : status === "saving"
      ? "saving"
      : status === "error"
        ? "error"
        : "saved"
  const word = t(display)
  const hint =
    display === "error"
      ? t("errorHint")
      : display === "offline"
        ? t("offlineHint")
        : t("saveNow")

  return (
    <button
      type="button"
      onClick={onSaveNow}
      title={hint}
      aria-label={`${word}. ${hint}`}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span aria-hidden className={cn("size-2 rounded-full", DOT_CLASSES[display])} />
      <span aria-live="polite" className="max-lg:sr-only">
        {word}
      </span>
    </button>
  )
}
