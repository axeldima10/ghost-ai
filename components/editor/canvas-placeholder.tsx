import { LayoutDashboard } from "lucide-react"

/** Stands in for the collaborative canvas until it is built. */
export function CanvasPlaceholder() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-page px-6 text-center text-copy-muted">
      <LayoutDashboard className="size-8" />
      <p>The canvas will appear here.</p>
    </div>
  )
}
