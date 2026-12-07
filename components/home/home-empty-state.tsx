"use client"

import { Plus } from "lucide-react"
import { useTranslations } from "next-intl"

import { useProjectActionsContext } from "@/components/editor/project-actions-context"
import { Button } from "@/components/ui/button"

/** A tiny canvas: three shapes joined by two connections. */
function CanvasIllustration({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 220 110" role="img" aria-label={label} className="w-56">
      <path
        d="M62 55 H96 M138 55 C152 55 152 28 166 28"
        fill="none"
        strokeWidth={1.5}
        strokeLinecap="round"
        className="stroke-copy-muted"
      />
      <rect x={10} y={38} width={52} height={34} rx={9} strokeWidth={1.5} className="fill-elevated stroke-surface-border-subtle" />
      <rect x={96} y={38} width={42} height={34} rx={17} strokeWidth={1.5} className="fill-accent-dim stroke-brand" />
      <g strokeWidth={1.5} className="fill-elevated stroke-surface-border-subtle">
        <path d="M166 16 v24 a22 7 0 0 0 44 0 v-24" />
        <ellipse cx={188} cy={16} rx={22} ry={7} />
      </g>
      <circle cx={188} cy={86} r={9} strokeWidth={1.5} strokeDasharray="3 3" className="fill-none stroke-copy-faint" />
    </svg>
  )
}

/** First-time user: nothing to list yet. One sentence, one action. */
export function HomeEmptyState() {
  const t = useTranslations("home.empty")
  const { openCreate } = useProjectActionsContext()

  return (
    <div className="enter surface flex flex-col items-center gap-4 px-6 py-10 text-center">
      <CanvasIllustration label={t("illustration")} />
      <p className="max-w-sm text-sm text-copy-muted">{t("description")}</p>
      <Button size="lg" className="rounded-xl" onClick={() => openCreate()}>
        <Plus />
        {t("action")}
      </Button>
    </div>
  )
}
