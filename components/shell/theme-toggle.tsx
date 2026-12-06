"use client"

import type { KeyboardEvent, MouseEvent } from "react"

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import { useTheme } from "@/hooks/use-theme"
import { cn } from "@/lib/utils"
import {
  THEME_PREFERENCES,
  setThemePreference,
  type ThemePreference,
} from "@/lib/theme"

const ICONS: Record<ThemePreference, LucideIcon> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
}

const REVEAL_DURATION_MS = 450

/**
 * Switches the theme with a circular reveal from the pointer (or the button
 * centre for keyboard use), when View Transitions are supported and motion is
 * allowed; otherwise switches instantly.
 */
function switchTheme(preference: ThemePreference, origin: { x: number; y: number }) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!document.startViewTransition || reduceMotion) {
    setThemePreference(preference)
    return
  }

  const transition = document.startViewTransition(() => {
    setThemePreference(preference)
  })
  const radius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  )
  void transition.ready.then(() => {
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${origin.x}px ${origin.y}px)`,
          `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
        ],
      },
      {
        duration: REVEAL_DURATION_MS,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        pseudoElement: "::view-transition-new(root)",
      },
    )
  })
}

function originOf(event: MouseEvent<HTMLButtonElement>) {
  // Keyboard "clicks" have no pointer position (detail 0): use the centre.
  if (event.detail > 0) return { x: event.clientX, y: event.clientY }
  const rect = event.currentTarget.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

interface ThemeToggleProps {
  className?: string
}

/** Light / dark / system segmented control (a radio group). */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const t = useTranslations("common.theme")
  const { preference } = useTheme()

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const index = THEME_PREFERENCES.indexOf(preference)
    const next =
      THEME_PREFERENCES[
        (index + step + THEME_PREFERENCES.length) % THEME_PREFERENCES.length
      ]
    const button = event.currentTarget.querySelector<HTMLButtonElement>(
      `[data-theme-option="${next}"]`,
    )
    button?.focus()
    const rect = button?.getBoundingClientRect()
    switchTheme(next, {
      x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
      y: rect ? rect.top + rect.height / 2 : 0,
    })
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("label")}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-surface-border bg-subtle/60 p-0.5",
        className,
      )}
    >
      {THEME_PREFERENCES.map((option) => {
        const Icon = ICONS[option]
        const label = t(option)
        const checked = option === preference
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={label}
            tabIndex={checked ? 0 : -1}
            data-theme-option={option}
            onClick={(event) => {
              if (!checked) switchTheme(option, originOf(event))
            }}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-lg text-copy-muted transition-colors duration-150",
              "hover:text-copy-primary",
              checked &&
                "bg-elevated text-copy-primary shadow-card ring-1 ring-surface-border-subtle",
            )}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
