"use client"

import { useState, type ReactNode } from "react"

import { CircleHelp } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog } from "@/components/editor/editor-dialog"
import {
  CANVAS_TOOLS,
  isToolAvailable,
  TOOL_LOCK_KEY,
} from "@/lib/canvas-tools"

/** Edit and view shortcuts handled by `useKeyboardShortcuts` and React Flow. */
const EDIT_SHORTCUTS = [
  { id: "undo", keys: ["ctrl", "Z"] },
  { id: "redo", keys: ["ctrl", "shift", "Z"] },
  { id: "duplicate", keys: ["ctrl", "D"] },
  { id: "group", keys: ["ctrl", "G"] },
  { id: "ungroup", keys: ["ctrl", "shift", "G"] },
  { id: "delete", keys: ["delete"] },
] as const

const VIEW_SHORTCUTS = [
  { id: "zoomIn", keys: ["+"] },
  { id: "zoomOut", keys: ["-"] },
  { id: "pan", keys: ["space", "drag"] },
] as const

/** Named keys, worded per language (`canvas.help.keys`); others are literal. */
const NAMED_KEYS = ["ctrl", "shift", "delete", "space", "drag"] as const
type NamedKey = (typeof NAMED_KEYS)[number]

function isNamedKey(key: string): key is NamedKey {
  return (NAMED_KEYS as readonly string[]).includes(key)
}

/**
 * Bottom-right help island (md+): "?" opens the keyboard shortcuts sheet,
 * built from the same tool table as the tool bar. Spec 43 extends the sheet
 * (the "?" key, AI shortcuts, ⌘ on Mac).
 */
export function ShortcutsHelp() {
  const t = useTranslations("canvas.help")
  const tTools = useTranslations("canvas.tools")
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        title={t("open")}
        className="glass absolute right-3 bottom-3 z-30 flex size-11 items-center justify-center rounded-2xl text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 max-md:hidden"
      >
        <CircleHelp className="size-5" />
      </button>
      <EditorDialog
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={t("description")}
        contentClassName="sm:max-w-xl"
      >
        <div className="scrollbar-thin -mx-2 grid max-h-[60vh] gap-5 overflow-y-auto px-2 sm:grid-cols-2">
          <ShortcutGroup title={t("groups.tools")}>
            {CANVAS_TOOLS.filter(isToolAvailable).map((tool) => (
              <ShortcutRow
                key={tool.id}
                label={tTools(`names.${tool.id}`)}
                keys={[tool.key.toUpperCase(), tool.digit]}
                alternative
              />
            ))}
            <ShortcutRow
              label={tTools("lock")}
              keys={[TOOL_LOCK_KEY.toUpperCase()]}
            />
          </ShortcutGroup>
          <div className="flex flex-col gap-5">
            <ShortcutGroup title={t("groups.edit")}>
              {EDIT_SHORTCUTS.map(({ id, keys }) => (
                <ShortcutRow key={id} label={t(`edit.${id}`)} keys={keys} />
              ))}
            </ShortcutGroup>
            <ShortcutGroup title={t("groups.view")}>
              {VIEW_SHORTCUTS.map(({ id, keys }) => (
                <ShortcutRow
                  key={id}
                  label={t(`view.${id}`)}
                  keys={keys}
                />
              ))}
            </ShortcutGroup>
          </div>
        </div>
      </EditorDialog>
    </>
  )
}

function ShortcutGroup({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="kicker">{title}</h3>
      <dl className="flex flex-col gap-1.5">{children}</dl>
    </section>
  )
}

function ShortcutRow({
  label,
  keys,
  alternative = false,
}: {
  label: string
  keys: readonly string[]
  /** The keys are alternatives ("R or 4"), not a combination. */
  alternative?: boolean
}) {
  const t = useTranslations("canvas.help")
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <dt className="text-copy-secondary">{label}</dt>
      <dd className="flex shrink-0 items-center gap-1 text-xs text-copy-muted">
        {keys.map((key, index) => (
          <span key={key} className="flex items-center gap-1">
            {index > 0 && <span>{alternative ? t("or") : "+"}</span>}
            <kbd className="tabular min-w-6 rounded-md border border-surface-border bg-elevated px-1.5 py-0.5 text-center font-mono text-[0.7rem] text-copy-primary">
              {isNamedKey(key) ? t(`keys.${key}`) : key}
            </kbd>
          </span>
        ))}
      </dd>
    </div>
  )
}
