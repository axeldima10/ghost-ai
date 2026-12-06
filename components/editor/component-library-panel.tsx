"use client"

import { useMemo, useState, type DragEvent, type ReactNode } from "react"

import { Group, Search, X } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { Button } from "@/components/ui/button"
import { useRecentLibraryItems } from "@/hooks/use-recent-library-items"
import {
  COMPONENT_DRAG_MIME,
  kindItem,
  placementOf,
  searchLibrary,
  techItem,
  type ComponentPlacement,
  type LibraryItem,
} from "@/lib/component-library"
import { ZONE_DRAG_MIME } from "@/lib/canvas-nodes"
import { addRecentLibraryItem } from "@/lib/library-recents"
import {
  COMPONENT_CATALOG,
  COMPONENT_CATEGORIES,
  type ComponentCategory,
} from "@/lib/system-components"
import { TECHNOLOGIES } from "@/lib/technologies"
import { cn } from "@/lib/utils"

/** Kinds and technologies of each category, in catalog order. */
const SECTIONS = COMPONENT_CATEGORIES.map((category) => ({
  category,
  kinds: COMPONENT_CATALOG.filter((kind) => kind.category === category).map(kindItem),
  technologies: TECHNOLOGIES.filter((tech) =>
    COMPONENT_CATALOG.some((kind) => kind.id === tech.kind && kind.category === category),
  ).map(techItem),
}))

interface ComponentLibraryPanelProps {
  isOpen: boolean
  onClose: () => void
  /** Places a component at the center of the view. */
  onPlace: (placement: ComponentPlacement) => void
  /** Places an empty zone at the center of the view (spec 40). */
  onPlaceZone: () => void
}

/**
 * Left glass panel opened by the library tool (K / 3): the system component
 * catalog. A search field (English and French names, technologies, aliases),
 * the recently used items, one section per category (its kinds, then its
 * technologies) and a Layout section with the zone (spec 40). Click an item
 * to place it at the center of the view, or drag it onto the canvas; a
 * technology places its kind with the technology set.
 */
export function ComponentLibraryPanel({
  isOpen,
  onClose,
  onPlace,
  onPlaceZone,
}: ComponentLibraryPanelProps) {
  const t = useTranslations("canvas.library")
  const tKeys = useTranslations("canvas.help.keys")
  const tCategories = useTranslations("canvas.components.categories")
  const [query, setQuery] = useState("")
  const results = useMemo(() => searchLibrary(query), [query])
  const recent = useRecentLibraryItems()
  const isSearching = query.trim() !== ""

  function place(item: LibraryItem) {
    addRecentLibraryItem(item.id)
    onPlace(placementOf(item))
  }

  function handleDragStart(event: DragEvent<HTMLButtonElement>, item: LibraryItem) {
    event.dataTransfer.setData(COMPONENT_DRAG_MIME, JSON.stringify(placementOf(item)))
    event.dataTransfer.effectAllowed = "copy"
    addRecentLibraryItem(item.id)
  }

  const itemProps = (item: LibraryItem) => ({
    item,
    onPlace: () => place(item),
    onDragStart: (event: DragEvent<HTMLButtonElement>) => handleDragStart(event, item),
  })

  return (
    <aside
      aria-label={t("title")}
      inert={!isOpen}
      className={cn(
        "glass absolute top-[4.5rem] left-3 z-30 flex w-72 max-w-[calc(100%-1.5rem)] flex-col rounded-2xl transition-[translate,opacity,visibility] duration-(--duration-slow) ease-out-expo bottom-[8.5rem]",
        isOpen
          ? "visible translate-x-0 opacity-100"
          : "invisible -translate-x-4 opacity-0",
      )}
    >
      <header className="flex items-center gap-2 py-2 pr-2 pl-4">
        <h2 className="flex-1 text-sm font-medium text-copy-primary">
          {t("title")}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("close")}
          className="rounded-xl"
        >
          <X className="size-4" />
        </Button>
      </header>

      <div className="px-3 pb-2">
        <label className="relative block">
          <span className="sr-only">{t("search")}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-copy-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return
              event.stopPropagation()
              if (query) setQuery("")
              else onClose()
            }}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            spellCheck={false}
            className="h-9 w-full rounded-xl border border-surface-border bg-elevated/70 pr-3 pl-9 text-sm text-copy-primary transition-colors outline-none placeholder:text-copy-faint focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]">
        {isSearching ? (
          results.length > 0 ? (
            <ul aria-label={t("results")} className="flex flex-col gap-0.5">
              {results.map((item) => (
                <li key={item.id}>
                  <LibraryRow {...itemProps(item)} showKind />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 py-6 text-center text-sm text-copy-muted">
              {t("noResults", { query: query.trim() })}
            </p>
          )
        ) : (
          <div className="flex flex-col gap-4">
            {recent.length > 0 ? (
              <Section title={t("recent")}>
                <ul className="flex flex-wrap gap-1">
                  {recent.map((item) => (
                    <li key={item.id}>
                      <LibraryChip {...itemProps(item)} />
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
            {SECTIONS.map((section) => (
              <Section key={section.category} title={tCategories(section.category)}>
                <CategoryItems section={section} itemProps={itemProps} />
              </Section>
            ))}
            <Section title={t("layout")}>
              <button
                type="button"
                draggable
                onClick={onPlaceZone}
                onDragStart={(event) => {
                  event.dataTransfer.setData(ZONE_DRAG_MIME, "zone")
                  event.dataTransfer.effectAllowed = "copy"
                }}
                aria-label={t("add", { name: t("zone") })}
                className={cn(itemButtonClass, "min-h-9 px-2 py-1.5 text-sm")}
              >
                <Group aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 leading-tight">{t("zone")}</span>
              </button>
              <p className="px-1 text-xs text-copy-muted">
                {t("zoneHint", { shortcut: `${tKeys("ctrl")}+G` })}
              </p>
            </Section>
            <p className="px-1 text-xs text-copy-faint">{t("hint")}</p>
          </div>
        )}
      </div>
    </aside>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="kicker px-1">{title}</h3>
      {children}
    </section>
  )
}

interface ItemProps {
  item: LibraryItem
  onPlace: () => void
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void
}

function CategoryItems({
  section,
  itemProps,
}: {
  section: { category: ComponentCategory; kinds: LibraryItem[]; technologies: LibraryItem[] }
  itemProps: (item: LibraryItem) => ItemProps
}) {
  return (
    <>
      <ul className="grid grid-cols-2 gap-0.5">
        {section.kinds.map((item) => (
          <li key={item.id}>
            <LibraryRow {...itemProps(item)} />
          </li>
        ))}
      </ul>
      {section.technologies.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {section.technologies.map((item) => (
            <li key={item.id}>
              <LibraryChip {...itemProps(item)} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

/** The name of an item and, for a technology, the kind it creates. */
function useItemNames(item: LibraryItem) {
  const tKinds = useTranslations("canvas.components.kinds")
  const kindName = tKinds(item.kind.id)
  return item.type === "tech"
    ? { name: item.tech.name, kindName }
    : { name: kindName, kindName: null }
}

const itemButtonClass =
  "flex w-full cursor-grab items-center gap-2 rounded-xl text-left text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"

/** A kind (or, in search results, any item) as an icon + name row. */
function LibraryRow({
  item,
  onPlace,
  onDragStart,
  showKind = false,
}: ItemProps & { showKind?: boolean }) {
  const t = useTranslations("canvas.library")
  const { name, kindName } = useItemNames(item)
  return (
    <button
      type="button"
      draggable
      onClick={onPlace}
      onDragStart={onDragStart}
      aria-label={kindName ? t("addTech", { name, kind: kindName }) : t("add", { name })}
      className={cn(itemButtonClass, "min-h-9 px-2 py-1.5 text-sm")}
    >
      <ComponentIcon
        kind={item.kind.id}
        tech={item.type === "tech" ? item.tech.id : undefined}
        brand
      />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="line-clamp-2">{name}</span>
        {showKind && kindName ? (
          <span className="block truncate text-xs text-copy-muted">{kindName}</span>
        ) : null}
      </span>
    </button>
  )
}

/** A technology (or a recent item) as a compact logo + name chip. */
function LibraryChip({ item, onPlace, onDragStart }: ItemProps) {
  const t = useTranslations("canvas.library")
  const { name, kindName } = useItemNames(item)
  const label = kindName ? t("addTech", { name, kind: kindName }) : t("add", { name })
  return (
    <button
      type="button"
      draggable
      onClick={onPlace}
      onDragStart={onDragStart}
      aria-label={label}
      title={kindName ? t("techTitle", { name, kind: kindName }) : undefined}
      className={cn(
        itemButtonClass,
        "w-auto gap-1.5 border border-surface-border bg-elevated/50 px-2 py-1 font-mono text-xs",
      )}
    >
      <ComponentIcon
        kind={item.kind.id}
        tech={item.type === "tech" ? item.tech.id : undefined}
        brand
        className="size-3.5"
      />
      {name}
    </button>
  )
}
