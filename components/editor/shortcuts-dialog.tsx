"use client"

import type { ReactNode } from "react"

import { CircleHelp } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog } from "@/components/editor/editor-dialog"
import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import {
  shortcutSheet,
  type ShortcutGroup as ShortcutGroupId,
  type ShortcutRowDefinition,
} from "@/lib/shortcuts"

/** The sheet's rows, built once from the shortcuts table (`lib/shortcuts.ts`). */
const SHEET = shortcutSheet()

/** Two balanced columns: Tools and Ghost AI, then Edit and View. */
const SHEET_COLUMNS: readonly (readonly ShortcutGroupId[])[] = [
  ["tools", "ai"],
  ["edit", "view"],
]

/**
 * Bottom-right help island (md+): opens the keyboard shortcuts sheet (also
 * the `?` key).
 */
export function ShortcutsHelpButton({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("canvas.help")
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("open")}
      aria-keyshortcuts="?"
      title={t("open")}
      className="glass island-enter absolute right-3 bottom-3 z-30 flex size-11 items-center justify-center rounded-2xl text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 max-md:hidden"
    >
      <CircleHelp className="size-5" />
    </button>
  )
}

/**
 * The keyboard shortcuts sheet (spec 43): Tools, Edit, View and AI, all
 * generated from the one shortcuts table that `useKeyboardShortcuts` also
 * matches, so the sheet never drifts from the keys. ⌘ on a Mac, Ctrl
 * elsewhere.
 */
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("canvas.help")
  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      contentClassName="sm:max-w-2xl"
    >
      <div className="scrollbar-thin -mx-2 grid max-h-[60vh] gap-5 overflow-y-auto px-2 sm:grid-cols-2">
        {SHEET_COLUMNS.map((column) => (
          <div key={column.join()} className="flex flex-col gap-5">
            {column.map((group) => (
              <ShortcutGroup key={group} title={t(`groups.${group}`)}>
                {SHEET[group].map((row) => (
                  <ShortcutRow key={rowKey(row)} row={row} />
                ))}
              </ShortcutGroup>
            ))}
          </div>
        ))}
      </div>
    </EditorDialog>
  )
}

function rowKey(row: ShortcutRowDefinition): string {
  return row.label.type === "lock" ? "lock" : row.label.id
}

function ShortcutGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="kicker">{title}</h3>
      <dl className="flex flex-col gap-1.5">{children}</dl>
    </section>
  )
}

function ShortcutRow({ row }: { row: ShortcutRowDefinition }) {
  const t = useTranslations("canvas.help")
  const tTools = useTranslations("canvas.tools")
  const label =
    row.label.type === "tool"
      ? tTools(`names.${row.label.id}`)
      : row.label.type === "lock"
        ? tTools("lock")
        : t(`actions.${row.label.id}`)
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <dt className="text-copy-secondary">{label}</dt>
      <dd>
        <ShortcutKeys keys={row.keys} alternative={row.alternative} />
      </dd>
    </div>
  )
}
