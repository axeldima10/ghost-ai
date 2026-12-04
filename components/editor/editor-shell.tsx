"use client"

import { useRef, useState, type ReactNode } from "react"

import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { ProjectDialogsContext } from "@/components/editor/project-dialogs-context"
import { ProjectSidebar } from "@/components/editor/project-sidebar"
import { useProjectDialogs } from "@/hooks/use-project-dialogs"

interface EditorShellProps {
  children: ReactNode
}

/** Editor chrome: owns the sidebar and project dialog state shared across the editor. */
export function EditorShell({ children }: EditorShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const dialogs = useProjectDialogs()

  function closeSidebar() {
    // Move focus out first: the sidebar becomes inert once closed.
    toggleRef.current?.focus()
    setIsSidebarOpen(false)
  }

  return (
    <ProjectDialogsContext value={dialogs}>
      <div className="flex h-dvh flex-col">
        <EditorNavbar
          toggleRef={toggleRef}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
        />
        <ProjectSidebar
          isOpen={isSidebarOpen}
          onClose={closeSidebar}
          projects={dialogs.projects}
          onCreateProject={dialogs.openCreate}
          onRenameProject={dialogs.openRename}
          onDeleteProject={dialogs.openDelete}
        />
        <main className="relative min-h-0 flex-1">{children}</main>
      </div>
      <ProjectDialogs dialogs={dialogs} />
    </ProjectDialogsContext>
  )
}
