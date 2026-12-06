"use client"

import { useSyncExternalStore } from "react"

import { useTranslations } from "next-intl"

import { cn } from "@/lib/utils"

type DayPeriod = "morning" | "afternoon" | "evening"

function currentPeriod(): DayPeriod {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return "morning"
  if (hour >= 12 && hour < 18) return "afternoon"
  return "evening"
}

const subscribe = () => () => {}

/**
 * "Good evening, Axel" / "Bonsoir Axel" and one line of guidance. The time
 * of day is the browser's, so the greeting stays hidden (keeping its space)
 * until the page has hydrated rather than showing the server's guess.
 */
export function HomeGreeting({ firstName }: { firstName: string | null }) {
  const t = useTranslations("home")
  const period = useSyncExternalStore<DayPeriod | null>(
    subscribe,
    currentPeriod,
    () => null,
  )
  const greeting = firstName
    ? t(`greeting.${period ?? "morning"}`, { name: firstName })
    : t(`greeting.${period ?? "morning"}Anonymous`)

  return (
    <div className="flex flex-col gap-2 text-center">
      <h1
        className={cn(
          "text-3xl font-semibold tracking-tight text-balance text-copy-primary sm:text-4xl",
          period === null && "invisible",
        )}
      >
        {greeting}
      </h1>
      <p className="text-copy-muted text-balance">{t("guidance")}</p>
    </div>
  )
}
