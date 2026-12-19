import { newElementFont } from "@/lib/canvas-fonts"
import type { Point } from "@/lib/canvas-layout"
import { createNodeId, ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { isComponentKind } from "@/lib/node-details"
import {
  COMPONENT_CATALOG,
  componentKindOf,
  type ComponentKindDefinition,
} from "@/lib/system-components"
import {
  TECHNOLOGIES,
  technologyOf,
  type CloudProvider,
  type TechnologyDefinition,
} from "@/lib/technologies"
import { CANVAS_NODE_TYPE, type ComponentKind, type ComponentNode } from "@/types/canvas"

/**
 * What the component library panel offers: kinds and technologies. Placing a
 * technology creates its kind with `tech` set (Redis = cache + redis).
 */
export type LibraryItem =
  | { type: "kind"; id: string; kind: ComponentKindDefinition }
  | { type: "tech"; id: string; kind: ComponentKindDefinition; tech: TechnologyDefinition }

/** Data-transfer type of a component dragged from the library. */
export const COMPONENT_DRAG_MIME = "application/x-ghost-component"

/** What a library drag carries and what placing an item needs. */
export interface ComponentPlacement {
  kind: ComponentKind
  /** A catalog technology ID. */
  tech?: string
}

export function kindItem(kind: ComponentKindDefinition): LibraryItem {
  return { type: "kind", id: `kind:${kind.id}`, kind }
}

export function techItem(tech: TechnologyDefinition): LibraryItem {
  return { type: "tech", id: `tech:${tech.id}`, kind: componentKindOf(tech.kind), tech }
}

/** Every kind, then every technology, in catalog order. */
export const ALL_ITEMS: readonly LibraryItem[] = [
  ...COMPONENT_CATALOG.map(kindItem),
  ...TECHNOLOGIES.map(techItem),
]

const ITEMS_BY_ID = new Map(ALL_ITEMS.map((item) => [item.id, item]))

/** The library item with this ID (`kind:cache`, `tech:redis`), if any. */
export function libraryItemOf(id: string): LibraryItem | undefined {
  return ITEMS_BY_ID.get(id)
}

export function placementOf(item: LibraryItem): ComponentPlacement {
  return item.type === "tech"
    ? { kind: item.kind.id, tech: item.tech.id }
    : { kind: item.kind.id }
}

/** Parses a drag payload; null when it is not a valid component. */
export function parseComponentPlacement(raw: string): ComponentPlacement | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== "object" || value === null) return null
  const { kind, tech } = value as Record<string, unknown>
  if (!isComponentKind(kind)) return null
  if (tech === undefined) return { kind }
  if (typeof tech !== "string" || !technologyOf(tech)) return null
  return { kind, tech }
}

/**
 * A new node for a placed component, centered on `center` (canvas
 * coordinates), drawn as its icon in its kind's color (the shape is kept for
 * the shape display). The label stays empty,
 * so the node shows the kind's name until someone names it.
 */
export function createComponentNode(
  { kind, tech }: ComponentPlacement,
  center: Point,
): ComponentNode {
  const definition = componentKindOf(kind)
  const { width, height } = ICON_NODE_SIZE
  return {
    id: createNodeId(kind),
    type: CANVAS_NODE_TYPE,
    position: { x: center.x - width / 2, y: center.y - height / 2 },
    width,
    height,
    data: {
      label: "",
      color: definition.color,
      shape: definition.shape,
      kind,
      ...(tech && { tech }),
      display: "icon",
      ...newElementFont(),
    },
  }
}

// ---------------------------------------------------------------------------
// Search

/**
 * Lowercase, accents removed, apostrophes and punctuation as spaces, so
 * "File d’attente", "file d'attente" and "file d attente" all match.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9#+]+/g, " ")
    .trim()
}

/** What finds a cloud provider's services ("aws", "azure", "gcp"…). */
const PROVIDER_TERMS: Record<CloudProvider, readonly string[]> = {
  aws: ["aws", "amazon web services"],
  azure: ["azure", "microsoft azure"],
  gcp: ["gcp", "google cloud"],
}

/** Normalized search terms of each item. */
const ITEM_TERMS = new Map(
  ALL_ITEMS.map((item) => [
    item.id,
    (item.type === "kind"
      ? [...item.kind.keywords]
      : [
          item.tech.name,
          item.tech.id,
          ...(item.tech.aliases ?? []),
          ...(item.tech.provider ? PROVIDER_TERMS[item.tech.provider] : []),
        ]
    ).map(normalizeSearchText),
  ]),
)

/** An item's search terms (English and French names, aliases), normalized. */
export function libraryItemTerms(item: LibraryItem): readonly string[] {
  return ITEM_TERMS.get(item.id) ?? []
}

/**
 * How well `terms` match `query`: 0 exact, 1 a term starts with it, 2 a word
 * starts with it, 3 it appears inside a term (3+ characters only, so "lb"
 * does not match the middle of a word); null for no match.
 */
function matchRank(terms: readonly string[], query: string): number | null {
  let best: number | null = null
  for (const term of terms) {
    let rank: number | null = null
    if (term === query) rank = 0
    else if (term.startsWith(query)) rank = 1
    else if (term.split(" ").some((word) => word.startsWith(query))) rank = 2
    else if (query.length >= 3 && term.includes(query)) rank = 3
    if (rank !== null && (best === null || rank < best)) best = rank
  }
  return best
}

/**
 * Kinds and technologies matching `query` in English or French, by name or
 * alias, best matches first (kinds before technologies on a tie, then
 * catalog order). Empty for a blank query.
 */
export function searchLibrary(query: string): LibraryItem[] {
  const wanted = normalizeSearchText(query)
  if (!wanted) return []
  const ranked: { item: LibraryItem; rank: number; order: number }[] = []
  ALL_ITEMS.forEach((item, order) => {
    const rank = matchRank(ITEM_TERMS.get(item.id) ?? [], wanted)
    if (rank !== null) ranked.push({ item, rank, order })
  })
  return ranked
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ item }) => item)
}
