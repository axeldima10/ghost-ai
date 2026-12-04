"use client"

import { useState, type FormEvent } from "react"

import { MOCK_PROJECTS } from "@/lib/mock-projects"
import { toProjectSlug } from "@/lib/project-slug"
import type { ProjectSummary } from "@/types/project"

export type ProjectDialogType = "create" | "rename" | "delete"

export interface ProjectDialogs {
  projects: ProjectSummary[]
  /** The open dialog, or null when none is open. */
  openDialog: ProjectDialogType | null
  /**
   * The project being renamed or deleted. Kept after the dialog closes so its
   * content does not change during the closing animation.
   */
  targetProject: ProjectSummary | null
  /** Name field shared by the Create and Rename dialogs. */
  name: string
  slug: string
  canSubmit: boolean
  isSubmitting: boolean
  setName: (name: string) => void
  openCreate: () => void
  openRename: (project: ProjectSummary) => void
  openDelete: (project: ProjectSummary) => void
  close: () => void
  submit: (event?: FormEvent) => Promise<void>
}

/**
 * Dialog, form and loading state for creating, renaming and deleting projects.
 * Works on in-memory mock data only: nothing is sent to an API or persisted.
 */
export function useProjectDialogs(): ProjectDialogs {
  const [projects, setProjects] = useState<ProjectSummary[]>(MOCK_PROJECTS)
  const [openDialog, setOpenDialog] = useState<ProjectDialogType | null>(null)
  const [targetProject, setTargetProject] = useState<ProjectSummary | null>(
    null
  )
  const [name, setName] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const trimmedName = name.trim()
  const slug = toProjectSlug(name)
  const canSubmit =
    !isSubmitting &&
    (openDialog === "delete" || (trimmedName !== "" && slug !== ""))

  function openCreate() {
    setName("")
    setOpenDialog("create")
  }

  function openRename(project: ProjectSummary) {
    setTargetProject(project)
    setName(project.name)
    setOpenDialog("rename")
  }

  function openDelete(project: ProjectSummary) {
    setTargetProject(project)
    setOpenDialog("delete")
  }

  function close() {
    if (isSubmitting) return
    setOpenDialog(null)
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!openDialog || !canSubmit) return

    setIsSubmitting(true)
    try {
      // Mock mutations; these become API calls once persistence exists.
      if (openDialog === "create") {
        setProjects((current) => [
          { id: crypto.randomUUID(), name: trimmedName, slug, isOwner: true },
          ...current,
        ])
      } else if (openDialog === "rename" && targetProject) {
        setProjects((current) =>
          current.map((project) =>
            project.id === targetProject.id
              ? { ...project, name: trimmedName, slug }
              : project
          )
        )
      } else if (openDialog === "delete" && targetProject) {
        setProjects((current) =>
          current.filter((project) => project.id !== targetProject.id)
        )
      }
      setOpenDialog(null)
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    projects,
    openDialog,
    targetProject,
    name,
    slug,
    canSubmit,
    isSubmitting,
    setName,
    openCreate,
    openRename,
    openDelete,
    close,
    submit,
  }
}
