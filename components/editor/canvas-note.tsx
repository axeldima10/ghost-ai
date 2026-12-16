"use client"

import { useState, type ReactNode } from "react"

import { CircleCheck, Info, Scale, TriangleAlert } from "lucide-react"
import { useTranslations } from "next-intl"

import { useReactFlow, type NodeProps } from "@xyflow/react"

import {
  InlineTextArea,
  SelectionOutline,
  useEnterToEdit,
  useIsOnlySelection,
  WidthResizeControls,
} from "@/components/editor/canvas-inline-text"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { isNoteTone, MIN_TEXT_WIDTH } from "@/lib/canvas-nodes"
import { noteColors } from "@/lib/note-tones"
import { fontClassOf } from "@/lib/canvas-fonts"
import { cn } from "@/lib/utils"
import {
  DEFAULT_NOTE_TONE,
  MAX_NOTE_TEXT_LENGTH,
  type NoteNode,
  type NoteTone,
} from "@/types/canvas"

/** Each tone's icon, shared with the properties panel. */
export const NOTE_TONE_ICONS: Record<NoteTone, (className: string) => ReactNode> = {
  info: (className) => <Info aria-hidden className={className} />,
  tradeoff: (className) => <Scale aria-hidden className={className} />,
  risk: (className) => <TriangleAlert aria-hidden className={className} />,
  decision: (className) => <CircleCheck aria-hidden className={className} />,
}

/**
 * A sticky note (spec 40): a decision, trade-off, risk or plain remark,
 * colored and marked with an icon by its tone (info neutral, trade-off
 * amber, risk red, decision violet). Free text up to 500 characters in
 * Excalifont in the Sketch style (Geist in Clean); its height follows the
 * text and only its width is resized. Edited like component labels:
 * double-click, or Enter while it is the only selection; a new empty note
 * opens for writing. No connection handles.
 */
export function CanvasNoteView({ id, data, selected }: NodeProps<NoteNode>) {
  const t = useTranslations("canvas.note")
  const { updateNodeData } = useReactFlow<NoteNode>()
  const { style: canvasStyle } = useCanvasPreferences()
  // A note made with the Note tool starts empty and selected: write in it.
  const [editing, setEditing] = useState(() => selected && data.text === "")
  const onlySelection = useIsOnlySelection(selected)
  useEnterToEdit(onlySelection && !editing, () => setEditing(true))

  const tone = isNoteTone(data.tone) ? data.tone : DEFAULT_NOTE_TONE
  const colors = noteColors(tone)

  return (
    <div
      className={cn(
        "relative w-full rounded-md border px-3 pt-2 pb-3 shadow-card",
        fontClassOf(data.font, canvasStyle),
      )}
      style={{ background: colors.fill, borderColor: colors.stroke, color: colors.text }}
      onDoubleClick={(event) => {
        event.stopPropagation()
        setEditing(true)
      }}
    >
      {selected && !editing ? <WidthResizeControls minWidth={MIN_TEXT_WIDTH} /> : null}
      {selected && !editing ? <SelectionOutline /> : null}
      <p
        className="mb-1 flex items-center gap-1.5 font-sans text-[10px] font-semibold tracking-[0.12em] uppercase opacity-80"
        style={{ color: colors.text }}
      >
        <span style={{ color: colors.stroke }}>{NOTE_TONE_ICONS[tone]("size-3.5")}</span>
        {t(`tones.${tone}`)}
      </p>
      {editing ? (
        <InlineTextArea
          value={data.text}
          placeholder={t("placeholder")}
          ariaLabel={t("label")}
          maxLength={MAX_NOTE_TEXT_LENGTH}
          onChange={(text) => updateNodeData(id, { text })}
          onStopEditing={() => setEditing(false)}
          className="text-sm leading-snug"
        />
      ) : (
        <p
          className={cn(
            "text-sm leading-snug whitespace-pre-wrap wrap-break-word select-none",
            !data.text && "opacity-40",
          )}
        >
          {data.text || t("placeholder")}
        </p>
      )}
    </div>
  )
}
