"use client"

import type { Ref } from "react"

import { GraduationCap, Play, Route, Share2, Sparkles, Square } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiActivity } from "@/components/editor/ai-activity"
import { dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { PresenceAvatars } from "@/components/editor/presence-avatars"
import { LanguageSwitch } from "@/components/shell/language-switch"
import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { shortcutKeys } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

/** Why play cannot start: the canvas is loading, or it has nothing to play. */
export type PlayUnavailableReason = "loading" | "noContent"

export interface PlayButtonState {
  isPlaying: boolean
  /** Null when something can be played. */
  unavailable: PlayUnavailableReason | null
  /** What there is to play (the menu's two choices). */
  canLesson: boolean
  canPath: boolean
  /** The play menu is open (`P` opens it too). */
  menuOpen: boolean
  onMenuOpenChange: (open: boolean) => void
  onLesson: () => void
  onPath: () => void
  onExit: () => void
}

interface WorkspaceActionsIslandProps {
  play: PlayButtonState
  /** The Play button, focused again when play mode ends. */
  playButtonRef?: Ref<HTMLButtonElement>
  onShare: () => void
  isAiOpen: boolean
  onToggleAi: () => void
  aiToggleRef?: Ref<HTMLButtonElement>
  className?: string
}

const playMenuItemClass = "items-start gap-2.5 rounded-lg px-2 py-2"

/**
 * Play (specs 47 and 47a): opens a menu with the lesson and the request
 * path, or leaves play mode while playing. Unavailable while the canvas
 * loads or when it has nothing to play; the tooltip says why (the button
 * stays focusable, so keyboard users hear it too).
 */
function PlayButton({
  play,
  buttonRef,
}: {
  play: PlayButtonState
  buttonRef?: Ref<HTMLButtonElement>
}) {
  const t = useTranslations("play")
  const key = shortcutKeys("play").join("")
  const buttonClass = cn(
    "rounded-xl text-copy-secondary aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
    (play.isPlaying || play.menuOpen) && "bg-accent-dim text-brand-ink",
  )

  if (play.isPlaying || play.unavailable) {
    const label = play.isPlaying ? t("button.stop") : t("button.start")
    const hint = play.isPlaying ? label : t(`button.${play.unavailable ?? "noContent"}`)
    return (
      <TooltipProvider delay={300}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                ref={buttonRef}
                variant="ghost"
                size="icon-lg"
                aria-label={play.isPlaying ? label : `${label}. ${hint}`}
                aria-pressed={play.isPlaying}
                aria-disabled={play.isPlaying ? undefined : true}
                onClick={play.isPlaying ? play.onExit : undefined}
                className={buttonClass}
              />
            }
          >
            {play.isPlaying ? <Square className="size-4" /> : <Play className="size-5" />}
          </TooltipTrigger>
          <TooltipContent side="bottom">{hint}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  return (
    <DropdownMenu open={play.menuOpen} onOpenChange={play.onMenuOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            ref={buttonRef}
            variant="ghost"
            size="icon-lg"
            aria-label={t("button.hint", { key })}
            aria-keyshortcuts={key}
            className={buttonClass}
          />
        }
      >
        <Play className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        aria-label={t("menu.label")}
        className="glass-strong bg-glass-strong w-80 rounded-xl p-1 shadow-glass ring-0"
      >
        <DropdownMenuItem
          onClick={play.onLesson}
          disabled={!play.canLesson}
          className={playMenuItemClass}
        >
          <GraduationCap className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-copy-primary">{t("menu.lesson")}</span>
            <span className="block text-xs text-copy-muted">
              {play.canLesson ? t("menu.lessonHint") : t("menu.noLesson")}
            </span>
          </span>
          <ShortcutKeys keys={shortcutKeys("lesson")} className="mt-0.5 pl-2" />
        </DropdownMenuItem>
        <DropdownMenuItem onClick={play.onPath} disabled={!play.canPath} className={playMenuItemClass}>
          <Route className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-copy-primary">{t("menu.path")}</span>
            <span className="block text-xs text-copy-muted">
              {play.canPath ? t("menu.pathHint") : t("button.noFlow")}
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Top-right island: presence avatars and the user menu, the app language
 * (in the title island's menu on small screens), Share (the accent)
 * and the AI button, which glows while Ghost AI is generating. Renders inside
 * the Liveblocks room (presence, AI activity).
 */
export function WorkspaceActionsIsland({
  play,
  playButtonRef,
  onShare,
  isAiOpen,
  onToggleAi,
  aiToggleRef,
  className,
}: WorkspaceActionsIslandProps) {
  const t = useTranslations("editor.navbar")
  const { isGenerating } = useAiActivity()

  return (
    <div
      className={cn(
        "glass island-enter flex h-12 items-center gap-1.5 rounded-2xl p-1.5",
        className,
      )}
    >
      <PresenceAvatars />
      <LanguageSwitch compact className="max-xl:hidden" />
      <PlayButton play={play} buttonRef={playButtonRef} />
      <Button
        onClick={onShare}
        aria-label={t("share")}
        className={cn("h-9 rounded-xl max-xl:w-9 max-xl:px-0", dialogPrimaryAction)}
      >
        <Share2 />
        <span className="max-xl:hidden">{t("share")}</span>
      </Button>
      <Button
        ref={aiToggleRef}
        variant="ghost"
        size="icon-lg"
        onClick={onToggleAi}
        aria-label={isAiOpen ? t("closeAi") : t("openAi")}
        aria-expanded={isAiOpen}
        aria-controls="ai-sidebar"
        data-coach="ai"
        className={cn(
          "rounded-xl text-copy-secondary",
          isAiOpen && "bg-accent-dim text-brand-ink",
          isGenerating && "ai-glow text-brand-ink",
        )}
      >
        <Sparkles className="size-5" />
      </Button>
    </div>
  )
}
