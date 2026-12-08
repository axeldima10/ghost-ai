"use client"

import { Boxes, LayoutTemplate, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { useWorkspaceCommands } from "@/components/editor/workspace-commands"
import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Centered hint on an empty canvas (spec 43): one sentence and the three
 * ways to start (ask Ghost AI, pick a template, open the components). It
 * fades away as soon as the first item is on the canvas.
 */
export function EmptyCanvasHint({
  visible,
  onOpenLibrary,
}: {
  visible: boolean
  onOpenLibrary: () => void
}) {
  const t = useTranslations("canvas.emptyHint")
  const commands = useWorkspaceCommands()

  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6 transition-opacity duration-(--duration-slow) ease-out-expo",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <p className="text-sm text-balance text-copy-muted">{t("text")}</p>
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          {commands && (
            <Button
              onClick={commands.openAi}
              className="h-9 rounded-xl bg-brand text-on-brand hover:bg-brand/90"
            >
              <Sparkles />
              {t("askAi")}
            </Button>
          )}
          {commands && (
            <Button variant="outline" onClick={commands.openTemplates} className="h-9 rounded-xl">
              <LayoutTemplate />
              {t("templates")}
            </Button>
          )}
          <Button variant="outline" onClick={onOpenLibrary} className="h-9 rounded-xl">
            <Boxes />
            {t("components")}
            <ShortcutKeys keys={["K"]} />
          </Button>
        </div>
      </div>
    </div>
  )
}
