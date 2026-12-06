"use client"

import type { ReactNode } from "react"

import { Copy, Trash2, Ungroup } from "lucide-react"
import { useTranslations } from "next-intl"

import { NOTE_TONE_ICONS } from "@/components/editor/canvas-note"
import { ZONE_KIND_ICONS } from "@/components/editor/canvas-zone"
import {
  PaletteSwatches,
  PropertyButton,
  PropertySection,
  PropertyTextField,
  SegmentedControl,
  type SegmentOption,
} from "@/components/editor/property-controls"
import type { SelectionActions } from "@/hooks/use-selection-actions"
import { nodeColorOf } from "@/lib/node-colors"
import { sharedValue } from "@/lib/selection-edits"
import {
  MAX_ZONE_LABEL_LENGTH,
  NOTE_TONES,
  ZONE_KINDS,
  type NoteNode,
  type NoteTone,
  type ZoneKind,
  type ZoneNode,
} from "@/types/canvas"

/** Duplicate and delete, shared by the zone, note and text sections. */
function LayoutActions({
  actions,
  extra,
}: {
  actions: SelectionActions
  extra?: ReactNode
}) {
  const t = useTranslations("canvas.properties")
  const tKeys = useTranslations("canvas.help.keys")
  return (
    <PropertySection title={t("sections.actions")}>
      <div className="flex gap-0.5 rounded-xl border border-surface-border bg-elevated/50 p-0.5">
        {extra}
        <PropertyButton
          label={t("actions.duplicate")}
          hint={t("actions.duplicateHint", { shortcut: `${tKeys("ctrl")}+D` })}
          icon={<Copy className="size-4" />}
          onClick={() => actions.duplicate()}
        />
        <PropertyButton
          label={t("actions.delete")}
          icon={<Trash2 className="size-4" />}
          onClick={actions.deleteSelection}
          tone="danger"
        />
      </div>
    </PropertySection>
  )
}

/**
 * The zone section of the properties panel (spec 40): kind (region, VPC,
 * subnet…, its name under the row), title, color, and ungroup, duplicate
 * and delete. Several zones show what they share ("Mixed" otherwise).
 */
export function ZoneProperties({
  zones,
  actions,
}: {
  zones: readonly ZoneNode[]
  actions: SelectionActions
}) {
  const t = useTranslations("canvas.properties")
  const tKinds = useTranslations("canvas.zone.kinds")
  const tKeys = useTranslations("canvas.help.keys")
  const kind = sharedValue(zones, (zone) => zone.data.zoneKind)
  const label = sharedValue(zones, (zone) => zone.data.label)
  const color = sharedValue(zones, (zone) => nodeColorOf(zone.data.color))

  const kindOptions: SegmentOption<ZoneKind>[] = ZONE_KINDS.map((value) => ({
    value,
    label: tKinds(value),
    icon: ZONE_KIND_ICONS[value]("size-4"),
  }))

  return (
    <>
      <PropertySection title={t("sections.zoneKind")}>
        <SegmentedControl
          label={t("sections.zoneKind")}
          options={kindOptions}
          value={kind}
          onChange={(zoneKind) => actions.updateZones((data) => ({ ...data, zoneKind }))}
        />
        <p className="text-xs text-copy-muted">{kind ? tKinds(kind) : t("mixed")}</p>
      </PropertySection>

      <PropertySection title={t("sections.zoneTitle")}>
        <PropertyTextField
          label={t("sections.zoneTitle")}
          value={label ?? ""}
          placeholder={label === undefined ? t("mixed") : t("zone.titlePlaceholder")}
          maxLength={MAX_ZONE_LABEL_LENGTH}
          onCommit={(text) =>
            actions.updateZones((data) => ({ ...data, label: text.replace(/\s+/g, " ").trim() }))
          }
        />
      </PropertySection>

      <PropertySection title={t("sections.color")}>
        <PaletteSwatches
          value={color}
          onChange={(next) => actions.updateZones((data) => ({ ...data, color: next }))}
        />
      </PropertySection>

      <LayoutActions
        actions={actions}
        extra={
          <PropertyButton
            label={t("zone.ungroup")}
            hint={t("zone.ungroupHint", { shortcut: `${tKeys("ctrl")}+${tKeys("shift")}+G` })}
            icon={<Ungroup className="size-4" />}
            onClick={() => actions.ungroup()}
          />
        }
      />
    </>
  )
}

/**
 * The note section of the properties panel (spec 40): its tone (info,
 * trade-off, risk, decision), which sets its color and icon.
 */
export function NoteProperties({
  notes,
  actions,
}: {
  notes: readonly NoteNode[]
  actions: SelectionActions
}) {
  const t = useTranslations("canvas.properties")
  const tTones = useTranslations("canvas.note.tones")
  const tone = sharedValue(notes, (note) => note.data.tone)
  const toneOptions: SegmentOption<NoteTone>[] = NOTE_TONES.map((value) => ({
    value,
    label: tTones(value),
    icon: NOTE_TONE_ICONS[value]("size-4"),
  }))

  return (
    <>
      <PropertySection title={t("sections.tone")}>
        <SegmentedControl
          label={t("sections.tone")}
          options={toneOptions}
          value={tone}
          onChange={(next) => actions.updateNotes((data) => ({ ...data, tone: next }))}
        />
        <p className="text-xs text-copy-muted">{tone ? tTones(tone) : t("mixed")}</p>
      </PropertySection>
      <LayoutActions actions={actions} />
    </>
  )
}

/** The free text section (spec 40): how to edit it, and its actions. */
export function TextProperties({ actions }: { actions: SelectionActions }) {
  const t = useTranslations("canvas.properties")
  return (
    <>
      <p className="px-1 text-xs text-copy-muted">{t("text.hint")}</p>
      <LayoutActions actions={actions} />
    </>
  )
}
