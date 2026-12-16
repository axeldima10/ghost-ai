"use client"

import type { ReactNode } from "react"

import {
  BringToFront,
  Circle,
  Copy,
  Cylinder,
  Diamond,
  Hexagon,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Pill,
  RectangleHorizontal,
  SendToBack,
  Shapes,
  Trash2,
  Type,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { CatalogPicker, type CatalogOption } from "@/components/editor/catalog-picker"
import { ComponentIcon } from "@/components/editor/component-icon"
import {
  PaletteSwatches,
  PropertyButton,
  PropertySection,
  PropertyTextField,
  SegmentedControl,
  type SegmentOption,
} from "@/components/editor/property-controls"
import type { SelectionActions } from "@/hooks/use-selection-actions"
import { searchLibrary } from "@/lib/component-library"
import { nodeDisplayOf } from "@/lib/node-appearance"
import { nodeColorOf } from "@/lib/node-colors"
import { isComponentKind } from "@/lib/node-details"
import {
  editableNodes,
  sharedValue,
  withNodeDescription,
  withNodeKind,
  withNodeTech,
  withNodeTextSize,
} from "@/lib/selection-edits"
import { COMPONENT_CATALOG } from "@/lib/system-components"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import { TECHNOLOGIES, technologyName, technologyOf } from "@/lib/technologies"
import {
  DEFAULT_NODE_TEXT_SIZE,
  MAX_NODE_DESCRIPTION_LENGTH,
  MAX_NODE_TECH_LENGTH,
  NODE_DISPLAYS,
  NODE_SHAPES,
  NODE_TEXT_SIZES,
  type ComponentKind,
  type ComponentNode,
  type NodeDisplay,
  type NodeShape,
  type NodeTextSize,
} from "@/types/canvas"

const SHAPE_ICONS: Record<NodeShape, ReactNode> = {
  rectangle: <RectangleHorizontal className="size-4" />,
  diamond: <Diamond className="size-4" />,
  circle: <Circle className="size-4" />,
  pill: <Pill className="size-4" />,
  cylinder: <Cylinder className="size-4" />,
  hexagon: <Hexagon className="size-4" />,
  // The queue is a cylinder lying on its side.
  queue: <Cylinder className="size-4 rotate-90" />,
}

const DISPLAY_ICONS: Record<NodeDisplay, ReactNode> = {
  shape: <Shapes className="size-4" />,
  icon: <ImageIcon className="size-4" />,
}

const TEXT_SIZE_ICON_CLASSES: Record<NodeTextSize, string> = {
  s: "size-3",
  m: "size-4",
  l: "size-5",
}

/** The "no kind" / "no technology" row of the pickers. */
const NONE_ID = "none"

/** A node's kind, if this version knows it (a newer client may not). */
function kindOf(node: ComponentNode): ComponentKind | null {
  return isComponentKind(node.data.kind) ? node.data.kind : null
}

/**
 * The node section of the properties panel (spec 39): component kind and
 * technology, display (shape or icon, 37a), description, color, shape, text size, layer and actions
 * (duplicate, lock, delete). With several nodes it shows what they share
 * ("Mixed" otherwise) and a change applies to all of them in one undo step.
 * Locked nodes are left as they are; when every selected node is locked,
 * only unlock, duplicate and the read-out stay available.
 */
export function NodeProperties({
  nodes,
  actions,
}: {
  nodes: readonly ComponentNode[]
  actions: SelectionActions
}) {
  const t = useTranslations("canvas.properties")
  const tKinds = useTranslations("canvas.components.kinds")
  const tCategories = useTranslations("canvas.components.categories")
  const tKeys = useTranslations("canvas.help.keys")

  const editable = editableNodes(nodes)
  const allLocked = editable.length === 0
  const someLocked = !allLocked && editable.length < nodes.length
  // What the controls show: the nodes a change would apply to.
  const shown = allLocked ? nodes : editable
  const mixed = t("mixed")

  const kind = sharedValue(shown, kindOf)
  const tech = sharedValue(shown, (node) => node.data.tech ?? null)
  const description = sharedValue(shown, (node) => node.data.description ?? "")
  const color = sharedValue(shown, (node) => nodeColorOf(node.data.color))
  const shape = sharedValue(shown, (node) => node.data.shape)
  const textSize = sharedValue(shown, (node) => node.data.textSize ?? DEFAULT_NODE_TEXT_SIZE)
  const display = sharedValue(shown, (node) => nodeDisplayOf(node.data, kindOf(node) !== null))
  // Only components (nodes with a kind) can be shown as an icon.
  const hasComponent = shown.some((node) => kindOf(node) !== null)
  // The kind that technologies are offered for: the shared one, if any.
  const techKind = kind ?? null

  function kindOption(id: ComponentKind): CatalogOption {
    const definition = COMPONENT_CATALOG.find((entry) => entry.id === id)
    return {
      id,
      label: tKinds(id),
      detail: definition ? tCategories(definition.category) : undefined,
      icon: <ComponentIcon kind={id} />,
    }
  }

  function searchKinds(query: string): CatalogOption[] {
    const kinds = query
      ? searchLibrary(query).flatMap((item) => (item.type === "kind" ? [item.kind.id] : []))
      : COMPONENT_CATALOG.map((entry) => entry.id)
    const none = { id: NONE_ID, label: t("kind.none"), icon: <RectangleHorizontal /> }
    return [...(query ? [] : [none]), ...kinds.map(kindOption)]
  }

  function searchTech(query: string): CatalogOption[] {
    const matches = query
      ? searchLibrary(query).flatMap((item) => (item.type === "tech" ? [item.tech] : []))
      : TECHNOLOGIES
    const offered = techKind ? matches.filter((entry) => entry.kind === techKind) : matches
    const options = offered.map((entry) => ({
      id: entry.id,
      label: entry.name,
      detail: tKinds(entry.kind),
      icon: <ComponentIcon kind={entry.kind} tech={entry.id} />,
    }))
    const none = { id: NONE_ID, label: t("tech.none") }
    return query || !tech ? options : [none, ...options]
  }

  const kindCurrent = kind ? { label: tKinds(kind), icon: <ComponentIcon kind={kind} /> } : null
  const techEntry = technologyOf(tech ?? undefined)
  const techCurrent = tech
    ? {
        label: technologyName(tech),
        icon: techEntry && (techEntry.logo || TECH_ICONS[techEntry.id]) ? <ComponentIcon kind={techEntry.kind} tech={tech} /> : undefined,
      }
    : null

  const shapeOptions: SegmentOption<NodeShape>[] = NODE_SHAPES.map((value) => ({
    value,
    label: t(`shapes.${value}`),
    icon: SHAPE_ICONS[value],
  }))
  const displayOptions: SegmentOption<NodeDisplay>[] = NODE_DISPLAYS.map((value) => ({
    value,
    label: t(`display.${value}`),
    icon: DISPLAY_ICONS[value],
  }))
  const textSizeOptions: SegmentOption<NodeTextSize>[] = NODE_TEXT_SIZES.map((value) => ({
    value,
    label: t(`textSizes.${value}`),
    icon: <Type className={TEXT_SIZE_ICON_CLASSES[value]} />,
  }))

  return (
    <>
      {allLocked || someLocked ? (
        <p className="flex items-start gap-1.5 rounded-xl bg-subtle px-2.5 py-2 text-xs text-copy-secondary">
          <Lock aria-hidden className="mt-px size-3.5 shrink-0" />
          {allLocked ? t("locked") : t("someLocked")}
        </p>
      ) : null}

      <PropertySection title={t("sections.component")}>
        <CatalogPicker
          label={t("kind.label")}
          current={kindCurrent}
          emptyText={kind === undefined ? mixed : t("kind.none")}
          placeholder={t("kind.placeholder")}
          search={searchKinds}
          onPick={(option) =>
            actions.updateNodes((data) =>
              withNodeKind(data, option.id === NONE_ID ? null : (option.id as ComponentKind)),
            )
          }
          noResults={(query) => t("kind.noResults", { query })}
          disabled={allLocked}
        />
        <CatalogPicker
          label={t("tech.label")}
          current={techCurrent}
          emptyText={tech === undefined ? mixed : t("tech.none")}
          placeholder={t("tech.placeholder")}
          search={searchTech}
          onPick={(option) =>
            actions.updateNodes((data) => withNodeTech(data, option.id === NONE_ID ? "" : option.id))
          }
          onFreeText={(text) => actions.updateNodes((data) => withNodeTech(data, text))}
          freeTextLabel={(text) => t("tech.useText", { text })}
          noResults={() => t("tech.noResults")}
          maxLength={MAX_NODE_TECH_LENGTH}
          disabled={allLocked}
        />
      </PropertySection>

      <PropertySection title={t("sections.display")}>
        <SegmentedControl
          label={t("sections.display")}
          options={displayOptions}
          value={hasComponent ? display : undefined}
          onChange={(next) => actions.setDisplay(next)}
          disabled={allLocked || !hasComponent}
        />
        {!hasComponent ? (
          <p className="text-xs text-copy-muted">{t("display.needsKind")}</p>
        ) : null}
      </PropertySection>

      <PropertySection title={t("sections.description")}>
        <PropertyTextField
          label={t("description.label")}
          value={description ?? ""}
          placeholder={description === undefined ? mixed : t("description.placeholder")}
          maxLength={MAX_NODE_DESCRIPTION_LENGTH}
          onCommit={(text) => actions.updateNodes((data) => withNodeDescription(data, text))}
          disabled={allLocked}
          mono
        />
      </PropertySection>

      <PropertySection title={t("sections.color")}>
        <PaletteSwatches
          value={color}
          onChange={(next) => actions.updateNodes((data) => ({ ...data, color: next }))}
          disabled={allLocked}
        />
      </PropertySection>

      <PropertySection title={t("sections.shape")}>
        <SegmentedControl
          label={t("sections.shape")}
          options={shapeOptions}
          value={shape}
          onChange={(next) => actions.updateNodes((data) => ({ ...data, shape: next }))}
          disabled={allLocked}
        />
      </PropertySection>

      <div className="grid grid-cols-2 items-end gap-3">
        <PropertySection title={t("sections.textSize")}>
          <SegmentedControl
            label={t("sections.textSize")}
            options={textSizeOptions}
            value={textSize}
            onChange={(next) => actions.updateNodes((data) => withNodeTextSize(data, next))}
            disabled={allLocked}
          />
        </PropertySection>
        <PropertySection title={t("sections.layer")}>
          <div className="flex gap-0.5 rounded-xl border border-surface-border bg-elevated/50 p-0.5">
            <PropertyButton
              label={t("layer.back")}
              icon={<SendToBack className="size-4" />}
              onClick={() => actions.restack("back")}
              disabled={allLocked}
            />
            <PropertyButton
              label={t("layer.front")}
              icon={<BringToFront className="size-4" />}
              onClick={() => actions.restack("front")}
              disabled={allLocked}
            />
          </div>
        </PropertySection>
      </div>

      <PropertySection title={t("sections.actions")}>
        <div className="flex gap-0.5 rounded-xl border border-surface-border bg-elevated/50 p-0.5">
          <PropertyButton
            label={t("actions.duplicate")}
            hint={t("actions.duplicateHint", { shortcut: `${tKeys("ctrl")}+D` })}
            icon={<Copy className="size-4" />}
            onClick={() => actions.duplicate()}
          />
          <PropertyButton
            label={t("actions.lock")}
            hint={allLocked ? t("actions.unlock") : t("actions.lock")}
            icon={allLocked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
            pressed={allLocked}
            onClick={() => actions.setLocked(!allLocked)}
          />
          <PropertyButton
            label={t("actions.delete")}
            icon={<Trash2 className="size-4" />}
            onClick={actions.deleteSelection}
            disabled={allLocked}
            tone="danger"
          />
        </div>
      </PropertySection>
    </>
  )
}
