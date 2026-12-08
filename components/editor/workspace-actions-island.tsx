"use client"

import type { Ref } from "react"

import { Play, Share2, Sparkles, Square } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiActivity } from "@/components/editor/ai-activity"
import { dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { PresenceAvatars } from "@/components/editor/presence-avatars"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { shortcutKeys } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

/** Why play cannot start: the canvas is loading, or it has no flow. */
export type PlayUnavailableReason = "loading" | "noFlow"

export interface PlayButtonState {
  isPlaying: boolean
  /** Null when play can start. */
  unavailable: PlayUnavailableReason | null
  onToggle: () => void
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

/**
 * Play the flows (spec 47): starts play mode, or leaves it while playing.
 * Unavailable while the canvas loads or when it has no flow; the tooltip
 * says why (the button stays focusable, so keyboard users hear it too).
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
  const label = play.isPlaying ? t("button.stop") : t("button.start")
  const hint = play.isPlaying
    ? label
    : play.unavailable
      ? t(`button.${play.unavailable}`)
      : t("button.hint", { key })
  return (
    <TooltipProvider delay={300}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              ref={buttonRef}
              variant="ghost"
              size="icon-lg"
              aria-label={play.unavailable && !play.isPlaying ? `${label}. ${hint}` : label}
              aria-keyshortcuts={play.isPlaying ? undefined : key}
              aria-pressed={play.isPlaying}
              aria-disabled={!play.isPlaying && play.unavailable ? true : undefined}
              onClick={!play.isPlaying && play.unavailable ? undefined : play.onToggle}
              className={cn(
                "rounded-xl text-copy-secondary aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
                play.isPlaying && "bg-accent-dim text-brand-ink",
              )}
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

/**
 * Top-right island: presence avatars and the user menu, Share (the accent)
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
