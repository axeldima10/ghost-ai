"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"

import { useUser } from "@clerk/nextjs"
import { useTranslations } from "next-intl"

import { dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { Button } from "@/components/ui/button"
import { hasSeenCoachMarks, markCoachMarksSeen } from "@/lib/onboarding"

/** The three steps, each pointing at a `data-coach` element. */
const STEPS = ["toolbar", "library", "ai"] as const
type CoachStep = (typeof STEPS)[number]

const CARD_WIDTH = 288
const MARGIN = 12
/** Room the card needs below its target before it goes above instead. */
const CARD_ROOM = 190

interface Placement {
  ring: CSSProperties
  card: CSSProperties
}

function placementFor(target: Element): Placement {
  const rect = target.getBoundingClientRect()
  const below = rect.bottom + CARD_ROOM < window.innerHeight
  const left = Math.min(
    Math.max(rect.left + rect.width / 2 - CARD_WIDTH / 2, MARGIN),
    window.innerWidth - CARD_WIDTH - MARGIN,
  )
  return {
    ring: {
      top: rect.top - 4,
      left: rect.left - 4,
      width: rect.width + 8,
      height: rect.height + 8,
    },
    card: below
      ? { top: rect.bottom + MARGIN, left, width: CARD_WIDTH }
      : { bottom: window.innerHeight - rect.top + MARGIN, left, width: CARD_WIDTH },
  }
}

/**
 * The first-run coach marks (spec 43): three short steps pointing at the
 * tool bar, the components library and Ghost AI, shown once per user the
 * first time they open a workspace (stored locally per user). Skip or
 * Escape ends them for good.
 */
export function CoachMarks({ enabled }: { enabled: boolean }) {
  const t = useTranslations("editor.coachMarks")
  const { user } = useUser()
  const userId = user?.id ?? null
  const [step, setStep] = useState<number | null>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!enabled || !userId || hasSeenCoachMarks(userId)) return
    // Wait a moment, so the islands have finished entering.
    const timer = setTimeout(() => setStep(0), 600)
    return () => clearTimeout(timer)
  }, [enabled, userId])

  const finish = useCallback(() => {
    if (userId) markCoachMarksSeen(userId)
    setStep(null)
    setPlacement(null)
  }, [userId])

  const current: CoachStep | null = step === null ? null : STEPS[step]

  // Follow the target (and the window size); a missing target skips ahead.
  useLayoutEffect(() => {
    if (!current) return
    function place() {
      const target = document.querySelector(`[data-coach="${current}"]`)
      if (!target || target.getClientRects().length === 0) {
        if (step === null || step + 1 >= STEPS.length) finish()
        else setStep(step + 1)
        return
      }
      setPlacement(placementFor(target))
    }
    place()
    window.addEventListener("resize", place)
    return () => window.removeEventListener("resize", place)
  }, [current, step, finish])

  useEffect(() => {
    if (current) nextRef.current?.focus()
  }, [current])

  if (!current || !placement || step === null) return null
  const isLast = step === STEPS.length - 1

  return (
    <>
      <div
        aria-hidden
        className="fade-in pointer-events-none fixed z-50 rounded-2xl ring-2 ring-brand ring-offset-2 ring-offset-transparent transition-[top,left,width,height] duration-(--duration-slow) ease-out-expo"
        style={placement.ring}
      />
      <div
        role="dialog"
        aria-labelledby="coach-mark-title"
        aria-describedby="coach-mark-text"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation()
            finish()
          }
        }}
        className="glass-strong fade-in fixed z-50 flex flex-col gap-3 rounded-2xl p-4 text-copy-primary shadow-glass"
        style={placement.card}
      >
        <div className="flex flex-col gap-1">
          <span className="kicker tabular">
            {t("progress", { step: step + 1, total: STEPS.length })}
          </span>
          <h2 id="coach-mark-title" className="text-sm font-semibold">
            {t(`steps.${current}.title`)}
          </h2>
          <p id="coach-mark-text" className="text-sm text-copy-secondary">
            {t(`steps.${current}.text`)}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={finish} className="text-copy-muted">
            {t("skip")}
          </Button>
          <Button
            ref={nextRef}
            size="sm"
            className={dialogPrimaryAction}
            onClick={() => (isLast ? finish() : setStep(step + 1))}
          >
            {isLast ? t("done") : t("next")}
          </Button>
        </div>
      </div>
    </>
  )
}
