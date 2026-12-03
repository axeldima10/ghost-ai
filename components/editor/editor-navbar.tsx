"use client"

import type { Ref } from "react"

import { UserButton } from "@clerk/nextjs"
import { PanelLeftClose, PanelLeftOpen } from "lucide-react"

import { Button } from "@/components/ui/button"

interface EditorNavbarProps {
  isSidebarOpen: boolean
  onToggleSidebar: () => void
  toggleRef?: Ref<HTMLButtonElement>
}

export function EditorNavbar({
  isSidebarOpen,
  onToggleSidebar,
  toggleRef,
}: EditorNavbarProps) {
  const SidebarIcon = isSidebarOpen ? PanelLeftClose : PanelLeftOpen

  return (
    <header className="flex h-14 shrink-0 items-center border-b border-surface-border bg-surface px-3">
      <div className="flex flex-1 items-center justify-start gap-2">
        <Button
          ref={toggleRef}
          variant="ghost"
          size="icon-lg"
          onClick={onToggleSidebar}
          aria-label={isSidebarOpen ? "Close sidebar" : "Open sidebar"}
          aria-expanded={isSidebarOpen}
        >
          <SidebarIcon className="size-5" />
        </Button>
      </div>
      <div className="flex flex-1 items-center justify-center gap-2" />
      <div className="flex flex-1 items-center justify-end gap-2">
        <UserButton />
      </div>
    </header>
  )
}
