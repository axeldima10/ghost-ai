"use client"

import { Check, CircleAlert, LoaderCircle, Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"
import { cn } from "@/lib/utils"

const STATUS_DISPLAY = {
  idle: { icon: Save, label: "Save", className: "" },
  saving: { icon: LoaderCircle, label: "Saving…", className: "" },
  saved: { icon: Check, label: "Saved", className: "text-success" },
  error: { icon: CircleAlert, label: "Save failed", className: "text-error" },
} as const satisfies Record<SaveStatus, unknown>

interface SaveStatusButtonProps {
  status: SaveStatus
  onSave: () => void
  /** Disabled until the canvas has loaded. */
  disabled?: boolean
}

/** Saves the canvas now; its icon and label show the autosave status. */
export function SaveStatusButton({
  status,
  onSave,
  disabled,
}: SaveStatusButtonProps) {
  const { icon: Icon, label, className } = STATUS_DISPLAY[status]

  return (
    <Button
      variant="outline"
      onClick={onSave}
      disabled={disabled}
      title={status === "error" ? "Save failed. Click to retry." : undefined}
    >
      <Icon
        className={cn(className, status === "saving" && "animate-spin")}
        aria-hidden
      />
      <span className="max-sm:sr-only" aria-live="polite">
        {label}
      </span>
    </Button>
  )
}
