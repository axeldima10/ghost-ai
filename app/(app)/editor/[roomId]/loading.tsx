import { CanvasLoading } from "@/components/editor/canvas-status"

// Suspense boundary for the workspace's auth check and project queries.
// The `app/(app)/editor/loading.tsx` boundary sits above the part that re-renders
// on client navigations into or between workspaces, so it would not show
// there; without this one, those navigations block (Cache Components).
export default function WorkspaceLoading() {
  return (
    <div className="h-dvh">
      <CanvasLoading />
    </div>
  )
}
