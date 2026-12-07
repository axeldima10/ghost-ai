"use client"

import { useTranslations } from "next-intl"

import { useIsMac } from "@/hooks/use-is-mac"
import { isNamedKey } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

/**
 * Keys of a shortcut as small `kbd` caps: a combination ("Ctrl + Z", "⌘ Z"
 * on a Mac) or alternatives ("R or 4"). Named keys are worded per language.
 */
export function ShortcutKeys({
  keys,
  alternative = false,
  className,
}: {
  keys: readonly string[]
  /** The keys are alternatives, not a combination. */
  alternative?: boolean
  className?: string
}) {
  const t = useTranslations("canvas.help")
  const isMac = useIsMac()

  function label(key: string): string {
    if (key === "mod") return isMac ? "⌘" : t("keys.ctrl")
    if (key === "shift" && isMac) return "⇧"
    return isNamedKey(key) ? t(`keys.${key}`) : key
  }

  return (
    <span className={cn("flex shrink-0 items-center gap-1 text-xs text-copy-muted", className)}>
      {keys.map((key, index) => (
        <span key={`${key}-${index}`} className="flex items-center gap-1">
          {index > 0 && (alternative || !isMac) && (
            <span>{alternative ? t("or") : "+"}</span>
          )}
          <kbd className="tabular min-w-6 rounded-md border border-surface-border bg-elevated px-1.5 py-0.5 text-center font-mono text-[0.7rem] text-copy-primary">
            {label(key)}
          </kbd>
        </span>
      ))}
    </span>
  )
}
