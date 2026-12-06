/**
 * Theme preference: light, dark, or follow the system. Stored per browser in
 * localStorage; applied as the `dark` class and `color-scheme` on <html>.
 *
 * The same rules run twice: as an inline script in the root layout, before
 * the first paint (no flash), and in the client store below (`useTheme`).
 */

export const THEME_PREFERENCES = ["light", "dark", "system"] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export type ResolvedTheme = Exclude<ThemePreference, "system">

export const THEME_STORAGE_KEY = "ghost-theme"

export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system"

const DARK_QUERY = "(prefers-color-scheme: dark)"

export function isThemePreference(value: unknown): value is ThemePreference {
  return (
    typeof value === "string" &&
    (THEME_PREFERENCES as readonly string[]).includes(value)
  )
}

/**
 * Runs in <head> before anything paints: reads the stored preference,
 * resolves "system" and sets the class. Kept dependency-free and wrapped in
 * try/catch (localStorage can be unavailable).
 */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(p!=="light"&&p!=="dark")p=window.matchMedia(${JSON.stringify(
  DARK_QUERY,
)}).matches?"dark":"light";var d=document.documentElement;d.classList.toggle("dark",p==="dark");d.style.colorScheme=p}catch(e){}})()`

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE
  } catch {
    return DEFAULT_THEME_PREFERENCE
  }
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light"
}

export function resolveTheme(
  preference: ThemePreference,
  system: ResolvedTheme,
): ResolvedTheme {
  return preference === "system" ? system : preference
}

/** Puts the resolved theme on <html>. */
export function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement
  root.classList.toggle("dark", theme === "dark")
  root.style.colorScheme = theme
}

/* ------------------------------------------------------------------ */
/* Client store, read with useSyncExternalStore                        */
/* ------------------------------------------------------------------ */

export interface ThemeSnapshot {
  preference: ThemePreference
  resolved: ResolvedTheme
}

/** What the server renders and hydration starts from. */
export const SERVER_THEME_SNAPSHOT: ThemeSnapshot = {
  preference: DEFAULT_THEME_PREFERENCE,
  resolved: "light",
}

const listeners = new Set<() => void>()
let snapshot: ThemeSnapshot | null = null

function computeSnapshot(): ThemeSnapshot {
  const preference = readPreference()
  return { preference, resolved: resolveTheme(preference, systemTheme()) }
}

function refresh() {
  const next = computeSnapshot()
  if (
    snapshot &&
    next.preference === snapshot.preference &&
    next.resolved === snapshot.resolved
  ) {
    return
  }
  snapshot = next
  applyTheme(next.resolved)
  listeners.forEach((listener) => listener())
}

export function getThemeSnapshot(): ThemeSnapshot {
  if (!snapshot) snapshot = computeSnapshot()
  return snapshot
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    window.matchMedia(DARK_QUERY).addEventListener("change", refresh)
    window.addEventListener("storage", onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.matchMedia(DARK_QUERY).removeEventListener("change", refresh)
      window.removeEventListener("storage", onStorage)
    }
  }
}

/** Another tab changed the preference. */
function onStorage(event: StorageEvent) {
  if (event.key === THEME_STORAGE_KEY) refresh()
}

/** Saves the preference and applies it right away. */
export function setThemePreference(preference: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Not persisted (private mode); still applied for this page.
  }
  refresh()
}

/** Re-applies the class from storage (React clears it on the dev remount). */
export function reapplyStoredTheme() {
  applyTheme(getThemeSnapshot().resolved)
}
