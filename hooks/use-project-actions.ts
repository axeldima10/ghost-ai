"use client"

import { useState, type FormEvent } from "react"

import { usePathname, useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

import { requestApi, requestFailure } from "@/lib/api-client"
import { EDITOR_HOME_PATH, workspacePath } from "@/lib/editor-routes"
import { savePendingStart } from "@/lib/pending-start"
import {
  isIdCollision,
  isUnconfirmedFailure,
  ownsProject,
  postProject,
} from "@/lib/project-create"
import { createRoomSuffix, toProjectRoomId } from "@/lib/project-slug"
import type { ProjectSummary } from "@/types/project"

export type ProjectDialogType = "create" | "rename" | "delete"

export interface CreateOptions {
  name?: string
  /** Starter template (`CanvasTemplate.id`) to import into the new canvas. */
  templateId?: string
}

export interface ProjectActions {
  /** The open dialog, or null when none is open. */
  openDialog: ProjectDialogType | null
  /**
   * The project being renamed or deleted. Kept after the dialog closes so its
   * content does not change during the closing animation.
   */
  targetProject: ProjectSummary | null
  /** Name field shared by the Create and Rename dialogs. */
  name: string
  /** Room ID (and project ID) the Create dialog will use; "" until the name has one. */
  roomId: string
  canSubmit: boolean
  isSubmitting: boolean
  /** Translated message for the last failed request, shown in the open dialog. */
  error: string | null
  setName: (name: string) => void
  /**
   * Opens the Create dialog, empty or prefilled with `name`. With
   * `templateId`, the new workspace imports that starter template.
   */
  openCreate: (options?: CreateOptions) => void
  openRename: (project: ProjectSummary) => void
  openDelete: (project: ProjectSummary) => void
  close: () => void
  submit: (event?: FormEvent) => Promise<void>
}

/**
 * Dialog state and API mutations for creating, renaming and deleting projects.
 * Create navigates to the new workspace; rename and delete refresh the server
 * data, and deleting the open workspace returns to /editor.
 */
export function useProjectActions(): ProjectActions {
  const t = useTranslations()
  const router = useRouter()
  const pathname = usePathname()
  const [openDialog, setOpenDialog] = useState<ProjectDialogType | null>(null)
  const [targetProject, setTargetProject] = useState<ProjectSummary | null>(
    null
  )
  const [name, setName] = useState("")
  const [roomSuffix, setRoomSuffix] = useState("")
  /** Room ID of a create whose outcome is unknown (it may exist on the server). */
  const [unconfirmedRoomId, setUnconfirmedRoomId] = useState<string | null>(
    null
  )
  /** Starter template the Create dialog will import, if any. */
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmedName = name.trim()
  const roomId = toProjectRoomId(name, roomSuffix)
  const canSubmit =
    !isSubmitting &&
    (openDialog === "delete" ||
      (openDialog === "create" && roomId !== "") ||
      (openDialog === "rename" && trimmedName !== ""))

  function open(dialog: ProjectDialogType) {
    setError(null)
    setOpenDialog(dialog)
  }

  function openCreate(options?: CreateOptions) {
    setName(options?.name ?? "")
    setTemplateId(options?.templateId ?? null)
    setRoomSuffix(createRoomSuffix())
    setUnconfirmedRoomId(null)
    open("create")
  }

  function openRename(project: ProjectSummary) {
    setTargetProject(project)
    setName(project.name)
    open("rename")
  }

  function openDelete(project: ProjectSummary) {
    setTargetProject(project)
    open("delete")
  }

  /** Updates the name field; editing clears the last request error. */
  function changeName(value: string) {
    setName(value)
    setError(null)
  }

  function close() {
    if (isSubmitting) return
    setOpenDialog(null)
  }

  function openWorkspace(projectId: string) {
    if (templateId) savePendingStart(projectId, { kind: "template", templateId })
    setUnconfirmedRoomId(null)
    setOpenDialog(null)
    router.push(workspacePath(projectId))
  }

  async function createProject() {
    // A previous attempt may have created the project without us hearing
    // back: reconcile before sending another create.
    if (unconfirmedRoomId && (await ownsProject(unconfirmedRoomId))) {
      openWorkspace(unconfirmedRoomId)
      return
    }

    let projectId: string
    try {
      projectId = await postProject(trimmedName, roomId)
    } catch (error) {
      if (isIdCollision(error)) {
        // Confirmed ID collision: a fresh suffix lets a retry succeed.
        setRoomSuffix(createRoomSuffix())
        setUnconfirmedRoomId(null)
      } else if (isUnconfirmedFailure(error)) {
        // Keep the suffix (and so the ID) so the retry can reconcile.
        setUnconfirmedRoomId(roomId)
      }
      throw error
    }
    openWorkspace(projectId)
  }

  async function renameProject(project: ProjectSummary) {
    await requestApi(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: "PATCH",
      body: { name: trimmedName },
    })
    setOpenDialog(null)
    router.refresh()
  }

  async function deleteProject(project: ProjectSummary) {
    await requestApi(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: "DELETE",
    })
    setOpenDialog(null)
    if (pathname === workspacePath(project.id)) {
      router.replace(EDITOR_HOME_PATH)
    } else {
      router.refresh()
    }
  }

  /** Human wording for a failed request, in the current language. */
  function describeFailure(caught: unknown): string {
    switch (requestFailure(caught)) {
      case 400:
        return t("projects.errors.invalidName")
      case 403:
        return t("projects.errors.notOwner")
      case 404:
        return t("projects.errors.notFound")
      case 409:
        return t("projects.errors.idTaken")
      case "network":
        return t("common.errors.network")
      case "unexpected":
        return t("common.errors.unexpected")
      default:
        return t("common.errors.generic")
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!openDialog || !canSubmit) return

    setIsSubmitting(true)
    setError(null)
    try {
      if (openDialog === "create") {
        await createProject()
      } else if (openDialog === "rename" && targetProject) {
        await renameProject(targetProject)
      } else if (openDialog === "delete" && targetProject) {
        await deleteProject(targetProject)
      }
    } catch (caught) {
      setError(describeFailure(caught))
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    openDialog,
    targetProject,
    name,
    roomId,
    canSubmit,
    isSubmitting,
    error,
    setName: changeName,
    openCreate,
    openRename,
    openDelete,
    close,
    submit,
  }
}
