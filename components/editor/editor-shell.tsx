"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"

import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectActionsContext } from "@/components/editor/project-actions-context"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { ProjectSidebar } from "@/components/editor/project-sidebar"
import { CommandPaletteButton, HomeCommandPalette } from "@/components/home/home-command-palette"
import { AiConnectionProvider } from "@/components/shell/ai-connection-provider"
import { useCommandPaletteShortcut } from "@/components/shell/command-palette"
import { useProjectActions } from "@/hooks/use-project-actions"
import { cn } from "@/lib/utils"
import type { EditorProjects } from "@/types/project"

/** Tailwind's `lg` breakpoint, where the sidebar is a panel instead of a sheet. */
const LARGE_SCREEN_QUERY = "(min-width: 64rem)"

interface EditorShellProps extends EditorProjects {
  children: ReactNode
  /** The page title shown in the navbar. */
  title: string
  /**
   * Whether the content makes room for the expanded sidebar (the home);
   * otherwise it makes room for the rail only and the panel floats over it.
   */
  reflowWithSidebar?: boolean
}

/** Whether a key press happens while the user is typing somewhere. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [contenteditable='true']") !== null
  )
}

/**
 * Projects home chrome: floating navbar and sidebar, the shared project
 * actions and the command palette (Ctrl/Cmd+K, spec 43). The workspace has its own chrome (`WorkspaceShell`).
 */
export function EditorShell({
  ownedProjects,
  sharedProjects,
  children,
  title,
  reflowWithSidebar = false,
}: EditorShellProps) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [sheetFocusesSearch, setSheetFocusesSearch] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const sheetSearchRef = useRef<HTMLInputElement>(null)
  const actions = useProjectActions()
  const [isPaletteOpen, setIsPaletteOpen] = useState(false)
  useCommandPaletteShortcut(isPaletteOpen, setIsPaletteOpen)

  /** Expands the rail (if needed) and focuses the sidebar's search field. */
  function focusSearch() {
    flushSync(() => setIsCollapsed(false))
    searchRef.current?.focus()
  }

  function openSheet(focusesSearch: boolean) {
    setSheetFocusesSearch(focusesSearch)
    setIsSheetOpen(true)
  }

  // `/` focuses the project search from anywhere but a text field or dialog.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTypingTarget(event.target) ||
        document.querySelector("[role='dialog'], [role='alertdialog']")
      ) {
        return
      }
      event.preventDefault()
      if (window.matchMedia(LARGE_SCREEN_QUERY).matches) {
        flushSync(() => setIsCollapsed(false))
        searchRef.current?.focus()
      } else {
        setSheetFocusesSearch(true)
        setIsSheetOpen(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  return (
    <AiConnectionProvider>
      <ProjectActionsContext value={actions}>
        <div className="flex h-dvh flex-col">
          <EditorNavbar
            title={title}
            onOpenSidebar={() => openSheet(false)}
            isSidebarOpen={isSheetOpen}
            actions={<CommandPaletteButton onOpen={() => setIsPaletteOpen(true)} />}
          />
          <ProjectSidebar
            ownedProjects={ownedProjects}
            sharedProjects={sharedProjects}
            isCollapsed={isCollapsed}
            onCollapsedChange={setIsCollapsed}
            isSheetOpen={isSheetOpen}
            onSheetOpenChange={setIsSheetOpen}
            focusSearchOnOpen={sheetFocusesSearch}
            searchRef={searchRef}
            sheetSearchRef={sheetSearchRef}
            onRequestSearch={focusSearch}
            onCreateProject={() => {
              setIsSheetOpen(false)
              actions.openCreate()
            }}
            onRenameProject={actions.openRename}
            onDeleteProject={actions.openDelete}
          />
          <main
            className={cn(
              "relative min-h-0 flex-1 transition-[padding] duration-(--duration-slow) ease-out-expo",
              // Rail: 8px margin + 56px wide; panel: 8px margin + 288px wide.
              reflowWithSidebar && !isCollapsed ? "lg:pl-[18.5rem]" : "lg:pl-16",
            )}
          >
            {children}
          </main>
        </div>
        <ProjectDialogs actions={actions} />
        <HomeCommandPalette
          open={isPaletteOpen}
          onOpenChange={setIsPaletteOpen}
          projects={[...ownedProjects, ...sharedProjects]}
          onNewProject={() => actions.openCreate()}
        />
      </ProjectActionsContext>
    </AiConnectionProvider>
  )
}
