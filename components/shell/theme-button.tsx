"use client"

import type { MouseEvent } from "react"

import { Moon, Sun } from "lucide-react"
import { useTranslations } from "next-intl"

import { useTheme } from "@/hooks/use-theme"
import { setThemePreference, type ThemePreference } from "@/lib/theme"
import { cn } from "@/lib/utils"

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

interface ThemeButtonProps {
  className?: string
}

/**
 * The theme switch (spec 52a): one round button, a sun in the light theme
 * and a moon in the dark one, turning into each other. The theme follows the
 * system until it is clicked, then keeps the visitor's choice. The icon comes
 * from the `dark` class the theme script sets before the first paint, so it
 * is right before hydration too.
 */
export function ThemeButton({ className }: ThemeButtonProps) {
  const t = useTranslations("common.theme")
  const { resolved } = useTheme()
  const next = resolved === "dark" ? "light" : "dark"
  const label = t(next === "dark" ? "toDark" : "toLight")

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => switchTheme(next, originOf(event))}
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-surface-border text-copy-primary outline-none transition-colors duration-(--duration-fast)",
        "hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <Sun aria-hidden className="theme-icon size-4 dark:scale-50 dark:-rotate-90 dark:opacity-0" />
      <Moon aria-hidden className="theme-icon absolute size-4 scale-50 rotate-90 opacity-0 dark:scale-100 dark:rotate-0 dark:opacity-100" />
    </button>
  )
}
