"use client"

import { Toaster } from "sonner"

import { useTheme } from "@/hooks/use-theme"

/**
 * The app's toasts (spec 43, `sonner`): bottom-center, on strong glass, with
 * an optional action ("Spec ready — Open"). Above the bottom tool bar on
 * small screens. Messages are short and come from the translated messages.
 */
export function AppToaster() {
  const { resolved } = useTheme()
  return (
    <Toaster
      position="bottom-center"
      theme={resolved}
      offset={16}
      mobileOffset={{ bottom: 120 }}
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "glass-strong flex w-(--width) items-center gap-3 rounded-2xl px-4 py-3 text-sm text-copy-primary shadow-glass",
          title: "font-medium",
          description: "text-xs text-copy-muted",
          icon: "text-copy-secondary",
          actionButton:
            "ml-auto shrink-0 rounded-lg bg-accent-dim px-2.5 py-1 text-xs font-medium text-brand-ink outline-none transition-colors duration-(--duration-fast) hover:bg-brand hover:text-on-brand focus-visible:ring-3 focus-visible:ring-ring/50",
          error: "text-error",
        },
      }}
    />
  )
}
