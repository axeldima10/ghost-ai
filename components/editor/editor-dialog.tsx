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

/** Shared dialog layout for the editor. Open state is controlled by the caller. */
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
          "gap-4 rounded-3xl border border-surface-border bg-elevated p-6 text-copy-primary ring-0",
          contentClassName,
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && (
            <DialogDescription className="text-copy-muted">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        {children}
        {footer && (
          <DialogFooter className="-mx-6 -mb-6 rounded-b-3xl border-surface-border bg-subtle/50 px-6 py-4">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
