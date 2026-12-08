"use client"

import type { ReactNode } from "react"

import { useViewport } from "@xyflow/react"
import { Maximize, Minus, Plus, Redo2, Undo2 } from "lucide-react"
import { useTranslations } from "next-intl"

export interface CanvasControlsProps {
  onZoomIn: () => void
  onZoomOut: () => void
  /** Back to 100%. */
  onZoomReset: () => void
  onFitView: () => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
}

/**
 * Bottom-left island (md+), raised above the Liveblocks badge: zoom out /
 * zoom % (resets to 100%) / zoom in, fit view, undo / redo. Below `md` undo / redo live in the bottom tool bar
 * and zoom is a pinch. Must render inside the React Flow provider.
 */
export function CanvasControls({
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onFitView,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: CanvasControlsProps) {
  const t = useTranslations("canvas.controls")
  const { zoom } = useViewport()
  const percent = Math.round(zoom * 100)

  return (
    <div
      role="toolbar"
      aria-label={t("label")}
      className="glass island-enter absolute bottom-16 left-3 z-30 flex items-center gap-0.5 rounded-2xl p-1 max-md:hidden"
    >
      <ControlButton label={t("zoomOut")} shortcut="-" onClick={onZoomOut}>
        <Minus className="size-4" />
      </ControlButton>
      <button
        type="button"
        onClick={onZoomReset}
        aria-label={t("zoomReset", { percent })}
        title={t("zoomReset", { percent })}
        className="tabular h-9 min-w-14 rounded-xl px-2 text-xs font-medium text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {percent}%
      </button>
      <ControlButton label={t("zoomIn")} shortcut="+" onClick={onZoomIn}>
        <Plus className="size-4" />
      </ControlButton>
      <ControlButton label={t("fitView")} onClick={onFitView}>
        <Maximize className="size-4" />
      </ControlButton>

      <div aria-hidden className="mx-0.5 h-5 w-px bg-surface-border" />

      <ControlButton
        label={t("undo")}
        shortcut="Ctrl+Z"
        onClick={onUndo}
        disabled={!canUndo}
      >
        <Undo2 className="size-4" />
      </ControlButton>
      <ControlButton
        label={t("redo")}
        shortcut="Ctrl+Shift+Z"
        onClick={onRedo}
        disabled={!canRedo}
      >
        <Redo2 className="size-4" />
      </ControlButton>
    </div>
  )
}

interface ControlButtonProps {
  label: string
  shortcut?: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}

function ControlButton({
  label,
  shortcut,
  onClick,
  disabled = false,
  children,
}: ControlButtonProps) {
  const t = useTranslations("canvas.controls")
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={shortcut ? t("withShortcut", { label, shortcut }) : label}
      className="flex size-9 items-center justify-center rounded-xl text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  )
}
