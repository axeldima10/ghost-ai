"use client"

import { useEffect, useState, type ReactNode } from "react"

import { Command } from "cmdk"
import { Search, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { ShortcutKeys } from "@/components/shell/shortcut-keys"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { isOverlayOpen } from "@/hooks/useKeyboardShortcuts"
import { rankCommandGroups } from "@/lib/command-search"
import { matchesShortcut } from "@/lib/shortcuts"

export interface CommandPaletteItem {
  id: string
  label: string
  /** Extra search words: the name in the other language, synonyms. */
  keywords?: readonly string[]
  icon?: ReactNode
  /** A muted word after the label (the kind of a technology). */
  hint?: string
  /** Keys shown on the right ("mod", "K"). */
  shortcut?: readonly string[]
  onSelect: () => void
}

export interface CommandPaletteGroup {
  id: string
  heading: string
  items: readonly CommandPaletteItem[]
}

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: readonly CommandPaletteGroup[]
  /** "Ask Ghost AI": sends the typed text to the AI. */
  onAsk?: (text: string) => void
}

/**
 * Opens and closes the palette with Ctrl/Cmd+K (the shortcuts table), from
 * anywhere, text fields included; not over another dialog or menu.
 */
export function useCommandPaletteShortcut(open: boolean, setOpen: (open: boolean) => void) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) return
      if (!matchesShortcut(event, "commandPalette")) return
      if (!open && isOverlayOpen()) return
      event.preventDefault()
      setOpen(!open)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, setOpen])
}

const itemClass =
  "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-copy-primary outline-none select-none data-[selected=true]:bg-accent-dim data-[selected=true]:text-brand-ink [&_svg]:shrink-0"

/**
 * The command palette (spec 43, `cmdk`): a glass dialog with a search field
 * and grouped commands, each with its shortcut on the right. Search is fuzzy,
 * accent-insensitive and bilingual (`rankCommandGroups` over label +
 * keywords), best group first.
 * When `onAsk` is given, typed text can be sent to Ghost AI as a last row.
 * Choosing an item closes the palette, then runs it.
 */
export function CommandPalette({ open, onOpenChange, groups, onAsk }: CommandPaletteProps) {
  const t = useTranslations("commandPalette")
  const [search, setSearch] = useState("")
  const [seenOpen, setSeenOpen] = useState(open)
  if (open !== seenOpen) {
    setSeenOpen(open)
    if (open) setSearch("")
  }
  // Filtered and ranked here (best group first), not by cmdk.
  const visibleGroups = rankCommandGroups(groups, search)
  const askText = search.trim()

  function run(action: () => void) {
    onOpenChange(false)
    action()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="glass-strong bg-glass-strong top-[18%] translate-y-0 gap-0 overflow-hidden rounded-3xl p-0 text-copy-primary shadow-glass ring-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{t("title")}</DialogTitle>
        <Command
          label={t("title")}
          loop
          shouldFilter={false}
          className="flex flex-col"
        >
          <div className="flex items-center gap-2 border-b border-surface-border px-4">
            <Search aria-hidden className="size-4 text-copy-muted" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder={onAsk ? t("placeholderWithAi") : t("placeholder")}
              className="h-12 w-full bg-transparent text-sm text-copy-primary outline-none placeholder:text-copy-faint"
            />
            <ShortcutKeys keys={["mod", "K"]} />
          </div>
          <Command.List className="scrollbar-thin max-h-[min(60vh,26rem)] overflow-y-auto p-2 [&_[cmdk-group-heading]]:kicker [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1">
            {visibleGroups.length === 0 && askText !== "" && (
              <p className="px-3 py-4 text-center text-sm text-copy-muted">
                {onAsk ? t("emptyWithAi") : t("empty")}
              </p>
            )}
            {visibleGroups.map((group) =>
              group.items.length === 0 ? null : (
                <Command.Group key={group.id} heading={group.heading}>
                  {group.items.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={item.id}
                      onSelect={() => run(item.onSelect)}
                      className={itemClass}
                    >
                      <span className="flex size-4 items-center justify-center opacity-80">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                        {item.hint && (
                          <span className="ml-2 text-xs text-copy-muted">{item.hint}</span>
                        )}
                      </span>
                      {item.shortcut && <ShortcutKeys keys={item.shortcut} />}
                    </Command.Item>
                  ))}
                </Command.Group>
              ),
            )}
            {onAsk && askText !== "" && (
              <Command.Group heading={t("groups.ask")}>
                <Command.Item
                  value={ASK_VALUE}
                  onSelect={() => run(() => onAsk(askText))}
                  className={itemClass}
                >
                  <Sparkles aria-hidden className="size-4 text-brand-ink" />
                  <span className="min-w-0 flex-1 truncate">
                    {t("ask", { text: askText })}
                  </span>
                </Command.Item>
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

/** cmdk value of the "Ask Ghost AI" row (never filtered out). */
const ASK_VALUE = "__ask-ghost-ai__"
