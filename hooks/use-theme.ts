"use client"

import { useSyncExternalStore } from "react"

import {
  getThemeSnapshot,
  SERVER_THEME_SNAPSHOT,
  setThemePreference,
  subscribeTheme,
  type ThemeSnapshot,
} from "@/lib/theme"

/**
 * The theme preference and the theme it resolves to. During server render and
 * hydration it reports the default (`system` / `light`), then the real value.
 */
export function useTheme(): ThemeSnapshot & {
  setPreference: typeof setThemePreference
} {
  const snapshot = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => SERVER_THEME_SNAPSHOT,
  )
  return { ...snapshot, setPreference: setThemePreference }
}
