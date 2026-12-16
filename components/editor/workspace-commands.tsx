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
  /** Opens the play menu (`P`, specs 47 and 47a): lesson or request path. */
  openPlayMenu: () => void
  /** Starts the lesson (`L`, spec 47a); does nothing without one. */
  startLesson: () => void
}

export const WorkspaceCommandsContext = createContext<WorkspaceCommands | null>(null)

export function useWorkspaceCommands(): WorkspaceCommands | null {
  return useContext(WorkspaceCommandsContext)
}
