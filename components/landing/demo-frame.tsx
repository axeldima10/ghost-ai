import type { ReactNode, Ref } from "react"

import { useTranslations } from "next-intl"

import type { HopCardPlacement } from "@/components/landing/hop-card-placement"
import { cn } from "@/lib/utils"

/**
 * The example's card, the same for the still the server draws and for the
 * player that replaces it: the diagram with its explanation card (under it
 * on a phone), the controls, and the choices beside them (below on smaller
 * screens). The heights are reserved so the swap does not move the page.
 */
export function DemoFrame({
  diagram,
  card,
  controls,
  side,
}: {
  diagram: ReactNode
  card: ReactNode
  controls?: ReactNode
  side?: ReactNode
}) {
  return (
    <div className="grid gap-5 rounded-[2rem] border border-surface-border bg-surface p-3 shadow-card sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* The card is placed in this box's width units (`cqw`). */}
        <div className="relative flex flex-col gap-4 @container">
          {diagram}
          {card}
        </div>
        <div className="flex h-9 items-center justify-end px-1">{controls}</div>
      </div>
      <div className="flex min-h-80 min-w-0 flex-col gap-5 sm:min-h-64 lg:min-h-[34rem]">{side}</div>
    </div>
  )
}

/** A length in the diagram's viewport units (320 across), in CSS. */
function units(value: number) {
  return `calc(${value.toFixed(2)} * 100cqw / 320)`
}

/**
 * One step in words, on the diagram next to the component the request
 * reaches, with an arrow pointing at it (spec 52a); under the diagram on a
 * phone. Keyed by step where it is used, so each step's card comes in anew.
 */
export function HopCard({
  number,
  total,
  source,
  target,
  isResponse,
  message,
  explain,
  placement,
  cardRef,
}: {
  number: number
  total: number
  source: string
  target: string
  isResponse: boolean
  message: string
  explain: string
  placement: HopCardPlacement
  cardRef?: Ref<HTMLDivElement>
}) {
  const t = useTranslations("play.caption")
  const isVertical = placement.side === "top" || placement.side === "bottom"

  return (
    <div
      ref={cardRef}
      style={{ left: units(placement.x), top: units(placement.y) }}
      className={cn(
        "hop-card z-10 flex flex-col gap-2 rounded-2xl border border-surface-border bg-elevated p-4 shadow-card",
        "max-md:min-h-48 md:absolute md:w-64 md:p-3.5 md:shadow-[0_18px_40px_-18px_var(--glass-edge),var(--card-shadow)]",
      )}
    >
      <span
        aria-hidden
        style={{
          [isVertical ? "left" : "top"]: units(placement.arrow),
          [placement.side]: "-6px",
        }}
        className={cn(
          "absolute size-3 -translate-1/2 rotate-45 border-surface-border-subtle bg-elevated max-md:hidden",
          placement.side === "top" && "translate-y-0 border-t border-l",
          placement.side === "bottom" && "translate-y-0 border-r border-b",
          placement.side === "left" && "translate-x-0 border-b border-l",
          placement.side === "right" && "translate-x-0 border-t border-r",
        )}
      />
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-copy-primary">
        <span className="tabular rounded-full bg-accent-dim px-2 py-0.5 text-brand-ink">
          {t("step", { number, total })}
        </span>
        <span>{t("route", { source, target })}</span>
        {isResponse && <span className="font-normal text-copy-muted">{t("response")}</span>}
      </p>
      <p title={message} className="rounded-lg bg-subtle px-2.5 py-1.5 font-mono text-[11px] leading-relaxed break-words text-copy-primary">
        <span className="md:line-clamp-2">{message}</span>
      </p>
      <p className="text-sm leading-relaxed text-pretty text-copy-secondary md:text-[13px] md:leading-snug">{explain}</p>
    </div>
  )
}

/**
 * The card's size in viewport units before it is measured: on a large screen
 * the diagram is about 720 px wide, and the card about 256 × 195 px.
 */
export const ESTIMATED_HOP_CARD = { width: 114, height: 86 }
