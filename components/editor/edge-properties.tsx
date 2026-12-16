"use client"

import { ArrowLeftRight, RotateCcw, Spline, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  ArrowHeadIcon,
  FlowIcon,
  RoutingIcon,
  StrokeIcon,
} from "@/components/editor/edge-style-icons"
import {
  PropertyButton,
  PropertySection,
  PropertyTextField,
  SegmentedControl,
  type SegmentOption,
} from "@/components/editor/property-controls"
import type { SelectionActions } from "@/hooks/use-selection-actions"
import { EDGE_PROTOCOLS, edgeProtocolOf } from "@/lib/edge-protocols"
import { edgeArrowheadsOf, edgeRoutingOf, edgeStrokeOf } from "@/lib/edge-style"
import {
  edgeDataOf,
  sharedValue,
  withEdgeLabel,
  withEdgeNote,
  withEdgeProtocol,
} from "@/lib/selection-edits"
import { cn } from "@/lib/utils"
import {
  ARROW_HEADS,
  EDGE_FLOWS,
  EDGE_ROUTINGS,
  EDGE_STROKES,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  type ArrowHead,
  type CanvasEdge,
  type CanvasEdgeData,
  type EdgeFlow,
} from "@/types/canvas"

/** Longest action label the field takes (the inline editor has no limit). */
const MAX_ACTION_LENGTH = 80

/**
 * The connection section of the properties panel (spec 39): flow, protocol
 * (preset chips or free text), action label and note, routing, stroke,
 * arrowheads at each end and "swap direction". With several connections it
 * shows what they share and a change applies to all of them in one undo
 * step. Routing, stroke and arrowheads picked here become the user's
 * defaults for new connections (spec 38).
 */
/** `data` without one optional field. */
function omitField<K extends keyof CanvasEdgeData>(data: CanvasEdgeData, key: K): CanvasEdgeData {
  const next = { ...data }
  delete next[key]
  return next
}

export function EdgeProperties({
  edges,
  actions,
}: {
  edges: readonly CanvasEdge[]
  actions: SelectionActions
}) {
  const t = useTranslations("canvas.properties")
  const mixed = t("mixed")
  const data = edges.map(edgeDataOf)

  const flow = sharedValue(data, (item) => item.flow ?? null)
  const protocol = sharedValue(data, (item) => item.protocol ?? "")
  const label = sharedValue(data, (item) => item.label)
  const note = sharedValue(data, (item) => item.note ?? "")
  const routing = sharedValue(data, edgeRoutingOf)
  const stroke = sharedValue(data, edgeStrokeOf)
  const startHead = sharedValue(data, (item) => edgeArrowheadsOf(item).start)
  const endHead = sharedValue(data, (item) => edgeArrowheadsOf(item).end)
  // The free-text field holds a protocol that is not a preset.
  const customProtocol = protocol && !edgeProtocolOf(protocol) ? protocol : ""

  const flowOptions: SegmentOption<EdgeFlow>[] = EDGE_FLOWS.map((value) => ({
    value,
    label: t(`flows.${value}`),
    icon: <FlowIcon flow={value} />,
  }))
  const routingOptions = EDGE_ROUTINGS.map((value) => ({
    value,
    label: t(`routings.${value}`),
    icon: <RoutingIcon routing={value} />,
  }))
  const strokeOptions = EDGE_STROKES.map((value) => ({
    value,
    label: t(`strokes.${value}`),
    icon: <StrokeIcon stroke={value} />,
  }))
  const headOptions = (end: "start" | "end"): SegmentOption<ArrowHead>[] =>
    ARROW_HEADS.map((value) => ({
      value,
      label: t(`arrowheads.heads.${value}`),
      icon: <ArrowHeadIcon head={value} end={end} />,
    }))

  return (
    <>
      <PropertySection title={t("sections.flow")}>
        <SegmentedControl
          label={t("sections.flow")}
          options={flowOptions}
          value={flow ?? undefined}
          onChange={(next) => actions.updateEdges((item) => ({ ...item, flow: next }))}
        />
        <p className="text-xs text-copy-muted" aria-hidden>
          {flow ? t(`flowNames.${flow}`) : flow === undefined ? mixed : " "}
        </p>
      </PropertySection>

      <PropertySection title={t("sections.protocol")}>
        <div role="group" aria-label={t("protocol.presets")} className="flex flex-wrap gap-1">
          {EDGE_PROTOCOLS.map((preset) => {
            const pressed = protocol === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={pressed}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() =>
                  actions.updateEdges((item) => withEdgeProtocol(item, pressed ? "" : preset.id))
                }
                className={cn(
                  "cursor-pointer rounded-lg border border-surface-border bg-elevated/50 px-1.5 py-0.5 font-mono text-[11px] text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50",
                  "aria-pressed:border-transparent aria-pressed:bg-accent-dim aria-pressed:text-brand-ink",
                )}
              >
                {preset.name}
              </button>
            )
          })}
        </div>
        <PropertyTextField
          label={t("protocol.label")}
          value={customProtocol}
          placeholder={protocol === undefined ? mixed : t("protocol.placeholder")}
          maxLength={MAX_EDGE_PROTOCOL_LENGTH}
          onCommit={(text) => actions.updateEdges((item) => withEdgeProtocol(item, text))}
          mono
        />
      </PropertySection>

      <PropertySection title={t("sections.action")}>
        <PropertyTextField
          label={t("action.label")}
          value={label ?? ""}
          placeholder={label === undefined ? mixed : t("action.placeholder")}
          maxLength={MAX_ACTION_LENGTH}
          onCommit={(text) => actions.updateEdges((item) => withEdgeLabel(item, text))}
        />
      </PropertySection>

      <PropertySection title={t("sections.note")}>
        <PropertyTextField
          label={t("note.label")}
          value={note ?? ""}
          placeholder={note === undefined ? mixed : t("note.placeholder")}
          maxLength={MAX_EDGE_NOTE_LENGTH}
          onCommit={(text) => actions.updateEdges((item) => withEdgeNote(item, text))}
        />
      </PropertySection>

      <div className="grid grid-cols-2 items-end gap-3">
        <PropertySection title={t("sections.routing")}>
          <SegmentedControl
            label={t("sections.routing")}
            options={routingOptions}
            value={routing}
            onChange={(next) => actions.setEdgeStyle({ routing: next })}
          />
        </PropertySection>
        <PropertySection title={t("sections.stroke")}>
          <SegmentedControl
            label={t("sections.stroke")}
            options={strokeOptions}
            value={stroke}
            onChange={(next) => actions.setEdgeStyle({ stroke: next })}
          />
        </PropertySection>
      </div>

      <PropertySection title={t("sections.arrowheads")}>
        <div className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-xs text-copy-muted">{t("arrowheads.start")}</span>
          <div className="min-w-0 flex-1">
            <SegmentedControl
              label={t("arrowheads.start")}
              options={headOptions("start")}
              value={startHead}
              onChange={(next) => actions.setEdgeArrowhead("start", next)}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-xs text-copy-muted">{t("arrowheads.end")}</span>
          <div className="min-w-0 flex-1">
            <SegmentedControl
              label={t("arrowheads.end")}
              options={headOptions("end")}
              value={endHead}
              onChange={(next) => actions.setEdgeArrowhead("end", next)}
            />
          </div>
        </div>
      </PropertySection>

      <PropertySection title={t("sections.actions")}>
        <div className="flex gap-0.5 rounded-xl border border-surface-border bg-elevated/50 p-0.5">
          <PropertyButton
            label={t("arrowheads.swap")}
            icon={<ArrowLeftRight className="size-4" />}
            onClick={actions.reverseEdges}
          />
          <PropertyButton
            label={t("actions.resetLabel")}
            icon={<RotateCcw className="size-4" />}
            disabled={!edges.some((edge) => edge.data?.labelPosition)}
            onClick={() => actions.updateEdges((item) => omitField(item, "labelPosition"))}
          />
          <PropertyButton
            label={t("actions.resetPath")}
            icon={<Spline className="size-4" />}
            disabled={!edges.some((edge) => edge.data?.bend || edge.data?.sourceAnchor || edge.data?.targetAnchor)}
            onClick={() =>
              actions.updateEdges((item) => omitField(omitField(omitField(item, "bend"), "sourceAnchor"), "targetAnchor"))
            }
          />
          <PropertyButton
            label={t("actions.delete")}
            icon={<Trash2 className="size-4" />}
            onClick={actions.deleteSelection}
            tone="danger"
          />
        </div>
      </PropertySection>
    </>
  )
}
