"use client"

import { Plus } from "lucide-react"

import { useProjectActionsContext } from "@/components/editor/project-actions-context"
import { Button } from "@/components/ui/button"

/** The /editor landing content shown when no project is open. */
export function EditorHome() {
  const { openCreate } = useProjectActionsContext()

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="flex max-w-md flex-col gap-2">
        <h1 className="text-2xl font-semibold text-copy-primary">
          Create a project or open an existing one
        </h1>
        <p className="text-copy-muted">
          Start a new architecture workspace, or choose a project from the
          sidebar.
        </p>
      </div>
      <Button size="lg" onClick={openCreate}>
        <Plus className="size-5" />
        New Project
      </Button>
    </div>
  )
}
