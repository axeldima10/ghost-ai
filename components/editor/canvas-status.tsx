import { LoaderCircle, TriangleAlert } from "lucide-react"

/** Shown while the Liveblocks room connects and its Storage loads. */
export function CanvasLoading() {
  return (
    <div
      role="status"
      className="flex h-full flex-col items-center justify-center gap-3 bg-page px-6 text-center text-copy-muted"
    >
      <LoaderCircle className="size-8 animate-spin" />
      <p>Loading canvas…</p>
    </div>
  )
}

/** Shown when the canvas cannot connect to its Liveblocks room. */
export function CanvasError() {
  return (
    <div
      role="alert"
      className="flex h-full flex-col items-center justify-center gap-3 bg-page px-6 text-center text-copy-muted"
    >
      <TriangleAlert className="size-8 text-error" />
      <p className="font-medium text-copy-primary">
        The canvas could not connect.
      </p>
      <p className="text-sm">Check your connection, then reload the page.</p>
    </div>
  )
}
