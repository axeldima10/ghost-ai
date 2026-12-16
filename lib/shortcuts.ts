import { CANVAS_TOOLS, isToolAvailable, TOOL_LOCK_KEY, type CanvasToolId } from "@/lib/canvas-tools"

/**
 * Every keyboard shortcut of the app, in one table (spec 43): the shortcuts
 * sheet is generated from it, and `useKeyboardShortcuts` (and the command
 * palette) match key presses with `matchesShortcut`, so the sheet never
 * drifts from what the keys do. Tool shortcuts come from `CANVAS_TOOLS`.
 */

export const SHORTCUT_GROUPS = ["tools", "edit", "view", "ai"] as const
export type ShortcutGroup = (typeof SHORTCUT_GROUPS)[number]

/** A named key, worded per language and platform (`canvas.help.keys`). */
export const NAMED_KEYS = ["mod", "shift", "alt", "delete", "space", "drag", "enter"] as const
export type NamedKey = (typeof NAMED_KEYS)[number]

export function isNamedKey(key: string): key is NamedKey {
  return (NAMED_KEYS as readonly string[]).includes(key)
}

/** A key combination: modifiers plus one key (`event.key`, lowercase). */
export interface KeyCombo {
  mod?: boolean
  shift?: boolean
  key: string
  /** Extra keys shown in the sheet only ("space" + "drag"). */
  display?: readonly string[]
}

export interface ShortcutDefinition {
  id: string
  group: ShortcutGroup
  /** The first combination is the one shown; the others also match. */
  combos: readonly KeyCombo[]
  /**
   * Handled elsewhere (React Flow, the browser's copy / paste events, the AI
   * composer): listed in the sheet, never matched by `matchesShortcut`.
   */
  handledElsewhere?: boolean
}

/** Shortcuts beside the tools, in sheet order. */
export const SHORTCUTS = [
  // Edit
  { id: "undo", group: "edit", combos: [{ mod: true, key: "z" }] },
  {
    id: "redo",
    group: "edit",
    combos: [
      { mod: true, shift: true, key: "z" },
      { mod: true, key: "y" },
    ],
  },
  { id: "copy", group: "edit", combos: [{ mod: true, key: "c" }], handledElsewhere: true },
  { id: "paste", group: "edit", combos: [{ mod: true, key: "v" }], handledElsewhere: true },
  { id: "duplicate", group: "edit", combos: [{ mod: true, key: "d" }] },
  { id: "group", group: "edit", combos: [{ mod: true, key: "g" }] },
  { id: "ungroup", group: "edit", combos: [{ mod: true, shift: true, key: "g" }] },
  {
    id: "delete",
    group: "edit",
    combos: [{ key: "delete" }, { key: "backspace" }],
    handledElsewhere: true,
  },
  // View
  { id: "commandPalette", group: "view", combos: [{ mod: true, key: "k" }] },
  { id: "shortcuts", group: "view", combos: [{ key: "?" }] },
  { id: "zoomIn", group: "view", combos: [{ key: "+" }, { key: "=" }] },
  { id: "zoomOut", group: "view", combos: [{ key: "-" }] },
  { id: "snapToGrid", group: "view", combos: [{ shift: true, key: "s" }] },
  { id: "play", group: "view", combos: [{ key: "p" }] },
  { id: "lesson", group: "view", combos: [{ key: "l" }] },
  {
    id: "pan",
    group: "view",
    combos: [{ key: " ", display: ["space", "drag"] }],
    handledElsewhere: true,
  },
  // AI
  { id: "toggleAi", group: "ai", combos: [{ key: "i" }] },
  { id: "sendMessage", group: "ai", combos: [{ key: "enter" }], handledElsewhere: true },
  {
    id: "newLine",
    group: "ai",
    combos: [{ shift: true, key: "enter" }],
    handledElsewhere: true,
  },
] as const satisfies readonly ShortcutDefinition[]

export type ShortcutId = (typeof SHORTCUTS)[number]["id"]

const SHORTCUTS_BY_ID = new Map<string, ShortcutDefinition>(
  SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]),
)

interface KeyEventLike {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

function matchesCombo(event: KeyEventLike, combo: KeyCombo): boolean {
  if (event.altKey) return false
  const modifier = event.metaKey || event.ctrlKey
  if (Boolean(combo.mod) !== modifier) return false
  const key = event.key.toLowerCase()
  if (key !== combo.key) return false
  // Symbols typed with Shift on some layouts ("?", "+") ignore Shift.
  const isLetter = /^[a-z]$/.test(combo.key)
  return isLetter || combo.key === "enter" ? Boolean(combo.shift) === event.shiftKey : true
}

/** Whether a key press is the shortcut `id` (any of its combinations). */
export function matchesShortcut(event: KeyEventLike, id: ShortcutId): boolean {
  const shortcut = SHORTCUTS_BY_ID.get(id)
  if (!shortcut || shortcut.handledElsewhere) return false
  return shortcut.combos.some((combo) => matchesCombo(event, combo))
}

/** The keys shown for a combination, in order ("mod", "shift", "Z"). */
export function comboKeys(combo: KeyCombo): string[] {
  if (combo.display) return [...combo.display]
  const keys: string[] = []
  if (combo.mod) keys.push("mod")
  if (combo.shift) keys.push("shift")
  if (combo.key === "delete" || combo.key === "enter") keys.push(combo.key)
  else keys.push(combo.key.length === 1 ? combo.key.toUpperCase() : combo.key)
  return keys
}

/** The keys shown for a shortcut (its first combination). */
export function shortcutKeys(id: ShortcutId): string[] {
  const shortcut = SHORTCUTS_BY_ID.get(id)
  return shortcut ? comboKeys(shortcut.combos[0]) : []
}

/** One row of the shortcuts sheet. */
export interface ShortcutRowDefinition {
  /** A tool (`canvas.tools.names.*`), the tool lock, or a shortcut (`canvas.help.actions.*`). */
  label: { type: "tool"; id: CanvasToolId } | { type: "lock" } | { type: "shortcut"; id: ShortcutId }
  keys: string[]
  /** The keys are alternatives ("R or 4"), not a combination. */
  alternative: boolean
}

/** The sheet's rows per group, from the tool table and `SHORTCUTS`. */
export function shortcutSheet(): Record<ShortcutGroup, ShortcutRowDefinition[]> {
  const sheet: Record<ShortcutGroup, ShortcutRowDefinition[]> = {
    tools: [],
    edit: [],
    view: [],
    ai: [],
  }
  for (const tool of CANVAS_TOOLS.filter(isToolAvailable)) {
    sheet.tools.push({
      label: { type: "tool", id: tool.id },
      keys: [tool.key.toUpperCase(), tool.digit],
      alternative: true,
    })
  }
  sheet.tools.push({
    label: { type: "lock" },
    keys: [TOOL_LOCK_KEY.toUpperCase()],
    alternative: false,
  })
  for (const shortcut of SHORTCUTS) {
    sheet[shortcut.group].push({
      label: { type: "shortcut", id: shortcut.id },
      keys: comboKeys(shortcut.combos[0]),
      alternative: false,
    })
  }
  return sheet
}
