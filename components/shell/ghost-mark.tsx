import { Ghost } from "lucide-react"
import { useTranslations } from "next-intl"

import { cn } from "@/lib/utils"

interface GhostMarkProps {
  /** Shows "Ghost AI" next to the mark; otherwise the mark is decorative. */
  withName?: boolean
  className?: string
}

/** The Ghost AI mark: a violet tile with the ghost, optionally named. */
export function GhostMark({ withName, className }: GhostMarkProps) {
  const t = useTranslations("common")

  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand shadow-card"
      >
        <Ghost className="size-4.5" />
      </span>
      {withName && (
        <span className="text-sm font-semibold tracking-tight text-copy-primary">
          {t("appName")}
        </span>
      )}
    </span>
  )
}
