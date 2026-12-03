"use client"

import { useRef, useState, type ReactNode } from "react"

import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectSidebar } from "@/components/editor/project-sidebar"

interface EditorShellProps {
  children: ReactNode
}

/** Editor chrome: owns the sidebar state shared by the navbar and sidebar. */
export function EditorShell({ children }: EditorShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)

  function closeSidebar() {
    // Move focus out first: the sidebar becomes inert once closed.
    toggleRef.current?.focus()
    setIsSidebarOpen(false)
  }

  return (
    <div className="flex h-dvh flex-col">
      <EditorNavbar
        toggleRef={toggleRef}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
      />
      <ProjectSidebar
        isOpen={isSidebarOpen}
        onClose={closeSidebar}
      />
      <main className="relative min-h-0 flex-1">{children}</main>
    </div>
  )
}
