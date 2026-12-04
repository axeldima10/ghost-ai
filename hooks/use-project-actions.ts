"use client"

import { useState, type FormEvent } from "react"

import { usePathname, useRouter } from "next/navigation"

import { EDITOR_HOME_PATH, workspacePath } from "@/lib/editor-routes"
import { createRoomSuffix, toProjectRoomId } from "@/lib/project-slug"
import type { ProjectSummary } from "@/types/project"

export type ProjectDialogType = "create" | "rename" | "delete"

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
  /** Message from the last failed request, shown in the open dialog. */
  error: string | null
  setName: (name: string) => void
  openCreate: () => void
  openRename: (project: ProjectSummary) => void
  openDelete: (project: ProjectSummary) => void
  close: () => void
  submit: (event?: FormEvent) => Promise<void>
}

/** An HTTP error answered by the project API (as opposed to a transport failure). */
class ProjectApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

/**
 * Whether a failed create may still have created the project on the server:
 * the request never got an answer, or the server failed while handling it.
 */
function isUnconfirmedFailure(error: unknown): boolean {
  return !(error instanceof ProjectApiError) || error.status >= 500
}

/**
 * Sends a project API request. Throws `ProjectApiError` with the API's
 * `{ error }` message on an HTTP error; transport failures throw as `fetch` does.
 */
async function requestProjectApi(
  url: string,
  init: { method: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }
): Promise<unknown> {
  const response = await fetch(url, {
    method: init.method,
    headers:
      init.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : `Request failed (${response.status})`
    throw new ProjectApiError(message, response.status)
  }
  return data
}

function readCreatedProjectId(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "project" in data &&
    typeof data.project === "object" &&
    data.project !== null &&
    "id" in data.project &&
    typeof data.project.id === "string"
  ) {
    return data.project.id
  }
  throw new Error("Unexpected response from the server")
}

/** Whether the signed-in user owns a project with this ID. */
async function ownsProject(projectId: string): Promise<boolean> {
  const data = await requestProjectApi("/api/projects", { method: "GET" })
  if (
    typeof data !== "object" ||
    data === null ||
    !("projects" in data) ||
    !Array.isArray(data.projects)
  ) {
    throw new Error("Unexpected response from the server")
  }
  return data.projects.some(
    (project: unknown) =>
      typeof project === "object" &&
      project !== null &&
      "id" in project &&
      project.id === projectId
  )
}

/**
 * Dialog state and API mutations for creating, renaming and deleting projects.
 * Create navigates to the new workspace; rename and delete refresh the server
 * data, and deleting the open workspace returns to /editor.
 */
export function useProjectActions(): ProjectActions {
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

  function openCreate() {
    setName("")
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

    let data: unknown
    try {
      data = await requestProjectApi("/api/projects", {
        method: "POST",
        body: { name: trimmedName, id: roomId },
      })
    } catch (error) {
      if (error instanceof ProjectApiError && error.status === 409) {
        // Confirmed ID collision: a fresh suffix lets a retry succeed.
        setRoomSuffix(createRoomSuffix())
        setUnconfirmedRoomId(null)
      } else if (isUnconfirmedFailure(error)) {
        // Keep the suffix (and so the ID) so the retry can reconcile.
        setUnconfirmedRoomId(roomId)
      }
      throw error
    }
    openWorkspace(readCreatedProjectId(data))
  }

  async function renameProject(project: ProjectSummary) {
    await requestProjectApi(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: "PATCH",
      body: { name: trimmedName },
    })
    setOpenDialog(null)
    router.refresh()
  }

  async function deleteProject(project: ProjectSummary) {
    await requestProjectApi(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: "DELETE",
    })
    setOpenDialog(null)
    if (pathname === workspacePath(project.id)) {
      router.replace(EDITOR_HOME_PATH)
    } else {
      router.refresh()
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
      setError(caught instanceof Error ? caught.message : "Something went wrong")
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
