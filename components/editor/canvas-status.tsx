import type { ReactNode } from "react"

import { LoaderCircle, TriangleAlert } from "lucide-react"
import { useTranslations } from "next-intl"

/**
 * Fills the canvas area with the same dot grid as the React Flow background
 * (24px gap, 1.5px dots), so loading and error states still read as the canvas.
 */
function CanvasBackdrop({
  role,
  children,
}: {
  role: "status" | "alert"
  children: ReactNode
}) {
  return (
    <div
      role={role}
      className="flex h-full flex-col items-center justify-center gap-3 bg-page bg-[radial-gradient(circle,var(--text-faint)_0.75px,transparent_1px)] bg-size-[24px_24px] px-6 text-center text-copy-muted"
    >
      {children}
    </div>
  )
}

/** Shown while the Liveblocks room connects and its Storage loads. */
export function CanvasLoading() {
  const t = useTranslations("canvas")
  return (
    <CanvasBackdrop role="status">
      <LoaderCircle className="size-8 animate-spin" />
      <p>{t("loading")}</p>
    </CanvasBackdrop>
  )
}

/** Shown when the canvas cannot connect to its Liveblocks room. */
export function CanvasError() {
  const t = useTranslations("canvas.error")
  return (
    <CanvasBackdrop role="alert">
      <TriangleAlert className="size-8 text-error" />
      <p className="font-medium text-copy-primary">{t("title")}</p>
      <p className="text-sm">{t("description")}</p>
    </CanvasBackdrop>
  )
}
