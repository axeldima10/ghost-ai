"use client"

import { createContext, useContext } from "react"

import type { ProjectActions } from "@/hooks/use-project-actions"

/** Shares the editor shell's project actions with the content it renders. */
export const ProjectActionsContext = createContext<ProjectActions | null>(null)

export function useProjectActionsContext(): ProjectActions {
  const actions = useContext(ProjectActionsContext)
  if (!actions) {
    throw new Error(
      "useProjectActionsContext must be used inside the editor shell"
    )
  }
  return actions
}
