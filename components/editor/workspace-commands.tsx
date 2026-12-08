"use client"

import { createContext, useContext } from "react"

/**
 * Workspace-level actions the canvas and its overlays can trigger without
 * owning the state (spec 43): the `I` and `?` keys, the empty-canvas hint
 * and the help button. Provided by `WorkspaceShell`; null elsewhere (a
 * canvas outside the workspace simply has no such actions).
 */
export interface WorkspaceCommands {
  openAi: () => void
  toggleAi: () => void
  openTemplates: () => void
  openShortcuts: () => void
  /** Starts play mode (`P`, spec 47); does nothing without a flow. */
  startPlay: () => void
}

export const WorkspaceCommandsContext = createContext<WorkspaceCommands | null>(null)

export function useWorkspaceCommands(): WorkspaceCommands | null {
  return useContext(WorkspaceCommandsContext)
}
