"use client"

import { useState } from "react"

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
import { MIN_TEXT_WIDTH } from "@/lib/canvas-nodes"
import { fontClassOf } from "@/lib/canvas-fonts"
import { cn } from "@/lib/utils"
import { MAX_NOTE_TEXT_LENGTH, type CanvasNode, type TextNode } from "@/types/canvas"

const TEXT_CLASS = "text-xl leading-tight font-semibold text-copy-primary"

/**
 * Free text on the canvas (spec 40), for titles such as "Checkout flow —
 * v2": no background or border, Excalifont in the Sketch style (Geist in
 * Clean). Its height follows the text and only its width is resized.
 * Edited like component labels; text made with the Text tool opens for
 * writing, and text left empty is removed when editing ends.
 */
export function CanvasTextView({ id, data, selected }: NodeProps<TextNode>) {
  const t = useTranslations("canvas.text")
  const { updateNodeData, deleteElements } = useReactFlow<CanvasNode>()
  const { style: canvasStyle } = useCanvasPreferences()
  const [editing, setEditing] = useState(() => selected && data.text === "")
  const onlySelection = useIsOnlySelection(selected)
  useEnterToEdit(onlySelection && !editing, () => setEditing(true))

  function stopEditing() {
    setEditing(false)
    if (data.text.trim() === "") void deleteElements({ nodes: [{ id }] })
  }

  return (
    <div
      className={cn("relative w-full", fontClassOf(data.font, canvasStyle))}
      onDoubleClick={(event) => {
        event.stopPropagation()
        setEditing(true)
      }}
    >
      {selected && !editing ? <WidthResizeControls minWidth={MIN_TEXT_WIDTH} /> : null}
      {selected && !editing ? <SelectionOutline /> : null}
      {editing ? (
        <InlineTextArea
          value={data.text}
          placeholder={t("placeholder")}
          ariaLabel={t("label")}
          maxLength={MAX_NOTE_TEXT_LENGTH}
          onChange={(text) => updateNodeData(id, { text })}
          onStopEditing={stopEditing}
          className={TEXT_CLASS}
        />
      ) : (
        <p
          className={cn(
            TEXT_CLASS,
            "whitespace-pre-wrap text-balance wrap-break-word select-none",
            !data.text && "opacity-40",
          )}
        >
          {data.text || t("placeholder")}
        </p>
      )}
    </div>
  )
}
