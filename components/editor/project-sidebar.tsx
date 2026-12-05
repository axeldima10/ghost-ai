"use client"

import {
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { workspacePath } from "@/lib/editor-routes"
import { cn } from "@/lib/utils"
import type { EditorProjects, ProjectSummary } from "@/types/project"

interface ProjectSidebarProps extends EditorProjects {
  isOpen: boolean
  onClose: () => void
  onCreateProject: () => void
  onRenameProject: (project: ProjectSummary) => void
  onDeleteProject: (project: ProjectSummary) => void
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

interface ProjectListProps {
  projects: ProjectSummary[]
  /** Rename and delete handlers; omitted for shared projects, which only the owner may change. */
  actions?: {
    onRename: (project: ProjectSummary) => void
    onDelete: (project: ProjectSummary) => void
  }
}

function ProjectList({ projects, actions }: ProjectListProps) {
  const pathname = usePathname()

  return (
    <ul className="flex flex-col gap-1">
      {projects.map((project) => (
        <li
          key={project.id}
          className="group flex items-center gap-1 rounded-xl py-1 pr-1 pl-3 text-sm text-copy-secondary hover:bg-subtle has-aria-[current=page]:bg-accent-dim has-aria-[current=page]:text-brand"
        >
          <Link
            href={workspacePath(project.id)}
            aria-current={
              pathname === workspacePath(project.id) ? "page" : undefined
            }
            className="min-w-0 flex-1 truncate rounded-lg py-1 outline-none focus-visible:text-copy-primary aria-[current=page]:font-medium"
          >
            {project.name}
          </Link>
          {actions && (
            // Always shown on touch screens; revealed on hover or focus from md up.
            <div className="flex shrink-0 items-center md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => actions.onRename(project)}
                aria-label={`Rename ${project.name}`}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="hover:text-destructive"
                onClick={() => actions.onDelete(project)}
                aria-label={`Delete ${project.name}`}
              >
                <Trash2 />
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

export function ProjectSidebar({
  isOpen,
  onClose,
  ownedProjects,
  sharedProjects,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
}: ProjectSidebarProps) {
  return (
    <>
      {/* Mobile only: dims the canvas and closes the sidebar when tapped. */}
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "fixed inset-x-0 top-14 bottom-0 z-30 bg-page/70 backdrop-blur-sm transition-opacity duration-200 md:hidden",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />

      {/* Fixed below the h-14 navbar, so it overlays the canvas without pushing it. */}
      <aside
        aria-label="Projects"
        inert={!isOpen}
        className={cn(
          "fixed top-16 bottom-2 left-2 z-40 flex w-72 flex-col rounded-2xl border border-surface-border bg-surface/95 shadow-2xl backdrop-blur-md transition-[translate,visibility] duration-200 ease-out",
          // Closed: slide fully off-screen (the extra 0.5rem covers the left offset),
          // then hide once the slide ends so no shadow or border can remain visible.
          isOpen ? "visible translate-x-0" : "invisible -translate-x-[calc(100%+0.5rem)]"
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
          <TabsContent value="my-projects" className="min-h-0 overflow-y-auto">
            {ownedProjects.length > 0 ? (
              <ProjectList
                projects={ownedProjects}
                actions={{ onRename: onRenameProject, onDelete: onDeleteProject }}
              />
            ) : (
              <EmptyState icon={FolderOpen} message="No projects yet" />
            )}
          </TabsContent>
          <TabsContent value="shared" className="min-h-0 overflow-y-auto">
            {sharedProjects.length > 0 ? (
              <ProjectList projects={sharedProjects} />
            ) : (
              <EmptyState icon={Users} message="Nothing shared with you yet" />
            )}
          </TabsContent>
        </Tabs>

        <div className="border-t border-surface-border p-3">
          <Button size="lg" className="w-full" onClick={onCreateProject}>
            <Plus />
            New Project
          </Button>
        </div>
      </aside>
    </>
  )
}
