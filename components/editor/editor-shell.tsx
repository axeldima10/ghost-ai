"use client"

import { useRef, useState, type ReactNode } from "react"

import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectActionsContext } from "@/components/editor/project-actions-context"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { ProjectSidebar } from "@/components/editor/project-sidebar"
import { useProjectActions } from "@/hooks/use-project-actions"
import type { EditorProjects } from "@/types/project"

interface EditorShellProps extends EditorProjects {
  children: ReactNode
}

/** Editor chrome: owns the sidebar and the project actions shared across the editor. */
export function EditorShell({
  ownedProjects,
  sharedProjects,
  children,
}: EditorShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const actions = useProjectActions()

  function closeSidebar() {
    // Move focus out first: the sidebar becomes inert once closed.
    toggleRef.current?.focus()
    setIsSidebarOpen(false)
  }

  return (
    <ProjectActionsContext value={actions}>
      <div className="flex h-dvh flex-col">
        <EditorNavbar
          toggleRef={toggleRef}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
        />
        <ProjectSidebar
          isOpen={isSidebarOpen}
          onClose={closeSidebar}
          ownedProjects={ownedProjects}
          sharedProjects={sharedProjects}
          onCreateProject={actions.openCreate}
          onRenameProject={actions.openRename}
          onDeleteProject={actions.openDelete}
        />
        <main className="relative min-h-0 flex-1">{children}</main>
      </div>
      <ProjectDialogs actions={actions} />
    </ProjectActionsContext>
  )
}
