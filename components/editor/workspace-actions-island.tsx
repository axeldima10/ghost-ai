"use client"

import type { Ref } from "react"

import { Share2, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiActivity } from "@/components/editor/ai-activity"
import { dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { PresenceAvatars } from "@/components/editor/presence-avatars"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface WorkspaceActionsIslandProps {
  onShare: () => void
  isAiOpen: boolean
  onToggleAi: () => void
  aiToggleRef?: Ref<HTMLButtonElement>
  className?: string
}

/**
 * Top-right island: presence avatars and the user menu, Share (the accent)
 * and the AI button, which glows while Ghost AI is generating. Renders inside
 * the Liveblocks room (presence, AI activity).
 */
export function WorkspaceActionsIsland({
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
