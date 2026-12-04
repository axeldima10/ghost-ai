"use client"

import { createContext, useContext } from "react"

import type { ProjectDialogs } from "@/hooks/use-project-dialogs"

/** Shares the editor shell's project dialogs with the pages it renders. */
export const ProjectDialogsContext = createContext<ProjectDialogs | null>(null)

export function useProjectDialogsContext(): ProjectDialogs {
  const dialogs = useContext(ProjectDialogsContext)
  if (!dialogs) {
    throw new Error(
      "useProjectDialogsContext must be used inside the editor shell"
    )
  }
  return dialogs
}
