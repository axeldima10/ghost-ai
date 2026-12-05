import { Download, FileText, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"

/**
 * Specs tab: the generate action and the generated specs. Shows one static
 * demo card until spec generation exists.
 */
export function AiSpecsPanel() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <Button className="w-full bg-ai text-white hover:bg-ai/80">
        <Sparkles />
        Generate Spec
      </Button>

      <article className="rounded-2xl border border-surface-border bg-elevated p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ai/15 text-ai-text">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-medium text-copy-primary">
              E-commerce Backend Spec
            </h3>
            <p className="text-xs text-copy-faint">Demo spec</p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled
            aria-label="Download spec (coming soon)"
          >
            <Download />
          </Button>
        </div>
        <p className="mt-3 line-clamp-3 text-xs text-copy-muted">
          An API gateway routes traffic to catalog, cart, order and payment
          services. Orders publish events to a queue consumed by inventory and
          notification workers; PostgreSQL stores orders and Redis caches the
          catalog.
        </p>
      </article>
    </div>
  )
}
