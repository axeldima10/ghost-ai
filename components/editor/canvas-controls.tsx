"use client"

import type { ReactNode } from "react"

import { Maximize, Minus, Plus, Redo2, Undo2 } from "lucide-react"

export interface CanvasControlsProps {
  onZoomIn: () => void
  onZoomOut: () => void
  onFitView: () => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
}

/** Floating pill at the bottom-left of the canvas: zoom and undo/redo. */
export function CanvasControls({
  onZoomIn,
  onZoomOut,
  onFitView,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: CanvasControlsProps) {
  return (
    <div
      role="toolbar"
      aria-label="Canvas controls"
      // Bottom-left beside the centered shape panel; on narrow screens the two
      // would overlap, so the bar moves up above it.
      className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-full border border-surface-border bg-surface/90 p-1.5 shadow-lg backdrop-blur max-md:bottom-20"
    >
      <ControlButton label="Zoom out" shortcut="-" onClick={onZoomOut}>
        <Minus className="size-4" />
      </ControlButton>
      <ControlButton label="Fit view" onClick={onFitView}>
        <Maximize className="size-4" />
      </ControlButton>
      <ControlButton label="Zoom in" shortcut="+" onClick={onZoomIn}>
        <Plus className="size-4" />
      </ControlButton>

      <div aria-hidden className="mx-1 h-5 w-px bg-surface-border" />

      <ControlButton
        label="Undo"
        shortcut="Ctrl+Z"
        onClick={onUndo}
        disabled={!canUndo}
      >
        <Undo2 className="size-4" />
      </ControlButton>
      <ControlButton
        label="Redo"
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
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      className="flex size-8 items-center justify-center rounded-full text-copy-muted transition-colors hover:bg-subtle hover:text-copy-primary disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  )
}
