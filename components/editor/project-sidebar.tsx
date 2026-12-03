"use client"

import { FolderOpen, Plus, Users, X, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

interface ProjectSidebarProps {
  isOpen: boolean
  onClose: () => void
}

interface EmptyStateProps {
  icon: LucideIcon
  message: string
}

function EmptyState({ icon: Icon, message }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-copy-muted">
      <Icon className="size-8" />
      <p>{message}</p>
    </div>
  )
}

export function ProjectSidebar({ isOpen, onClose }: ProjectSidebarProps) {
  return (
    // Fixed below the h-14 navbar, so it overlays the canvas without pushing it.
    <aside
      aria-label="Projects"
      inert={!isOpen}
      className={cn(
        "fixed top-16 bottom-2 left-2 z-40 flex w-72 flex-col rounded-2xl border border-surface-border bg-surface/95 shadow-2xl backdrop-blur-md transition-transform duration-200 ease-out",
        // The extra 0.5rem covers the left offset so nothing peeks in when closed.
        isOpen ? "translate-x-0" : "-translate-x-[calc(100%+0.5rem)]"
      )}
    >
      <div className="flex items-center justify-between border-b border-surface-border py-2 pr-2 pl-4">
        <h2 className="text-sm font-medium text-copy-primary">Projects</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close sidebar"
        >
          <X className="size-5" />
        </Button>
      </div>

      <Tabs defaultValue="my-projects" className="min-h-0 flex-1 p-3">
        <TabsList className="w-full">
          <TabsTrigger value="my-projects">My Projects</TabsTrigger>
          <TabsTrigger value="shared">Shared</TabsTrigger>
        </TabsList>
        <TabsContent value="my-projects">
          <EmptyState icon={FolderOpen} message="No projects yet" />
        </TabsContent>
        <TabsContent value="shared">
          <EmptyState icon={Users} message="Nothing shared with you yet" />
        </TabsContent>
      </Tabs>

      <div className="border-t border-surface-border p-3">
        <Button size="lg" className="w-full">
          <Plus />
          New Project
        </Button>
      </div>
    </aside>
  )
}
