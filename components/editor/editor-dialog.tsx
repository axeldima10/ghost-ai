"use client"

import type { ComponentProps, ReactNode, RefObject } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/** The dialog's main action: the accent (the 10% role in ui-context.md). */
export const dialogPrimaryAction =
  "bg-brand text-on-brand hover:bg-brand/90 focus-visible:ring-ring/50"

/** A destructive main action, in the error color. */
export const dialogDestructiveAction =
  "bg-error text-on-error hover:bg-error/90 focus-visible:border-error focus-visible:ring-error/30 dark:bg-error dark:hover:bg-error/90"

interface EditorDialogProps extends ComponentProps<typeof Dialog> {
  title: string
  description?: ReactNode
  /** Footer actions, usually one or more buttons. */
  footer?: ReactNode
  /** Element to focus when the dialog opens; defaults to Base UI's behavior. */
  initialFocus?: RefObject<HTMLElement | null>
  /** Extra classes for the dialog panel, such as a wider max width. */
  contentClassName?: string
  children?: ReactNode
}

/**
 * Shared dialog layout for the editor, on strong glass. Open state is
 * controlled by the caller. Give the main action `dialogPrimaryAction` (or
 * `dialogDestructiveAction`) and the others `variant="outline"`.
 */
export function EditorDialog({
  title,
  description,
  footer,
  initialFocus,
  contentClassName,
  children,
  ...dialogProps
}: EditorDialogProps) {
  return (
    <Dialog {...dialogProps}>
      <DialogContent
        initialFocus={initialFocus ?? true}
        className={cn(
          // `bg-glass-strong` replaces the popover background; the shadow
          // utility keeps the glass shadow next to the removed ring.
          "glass-strong bg-glass-strong gap-5 rounded-3xl p-6 text-copy-primary shadow-glass ring-0",
          contentClassName,
        )}
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="text-copy-muted">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        {children}
        {footer && (
          <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0 pt-1">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
