"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"

import { requestApi } from "@/lib/api-client"
import { workspacePath } from "@/lib/editor-routes"
import type { Collaborator } from "@/types/collaborator"

/** How long the copy-link button shows `Copied!`. */
const COPIED_FEEDBACK_MS = 2000

export interface ShareDialog {
  isOpen: boolean
  /** Whether the user may invite and remove; refreshed from the API on open. */
  isOwner: boolean
  collaborators: Collaborator[]
  isLoading: boolean
  /** Message from the last failed request. */
  error: string | null
  email: string
  isInviting: boolean
  /** Collaborator whose removal is in flight. */
  removingId: string | null
  copied: boolean
  setEmail: (email: string) => void
  open: () => void
  close: () => void
  invite: (event: FormEvent) => Promise<void>
  remove: (collaborator: Collaborator) => Promise<void>
  copyLink: () => Promise<void>
}

function isCollaborator(value: unknown): value is Collaborator {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === "string" &&
    typeof record.email === "string" &&
    (record.name === null || typeof record.name === "string") &&
    (record.imageUrl === null || typeof record.imageUrl === "string")
  )
}

function readCollaboratorList(data: unknown) {
  if (typeof data === "object" && data !== null) {
    const { collaborators, isOwner } = data as Record<string, unknown>
    if (
      Array.isArray(collaborators) &&
      collaborators.every(isCollaborator) &&
      typeof isOwner === "boolean"
    ) {
      return { collaborators, isOwner }
    }
  }
  throw new Error("Unexpected response from the server")
}

function readCollaborator(data: unknown): Collaborator {
  if (typeof data === "object" && data !== null) {
    const { collaborator } = data as Record<string, unknown>
    if (isCollaborator(collaborator)) return collaborator
  }
  throw new Error("Unexpected response from the server")
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong"
}

/**
 * Share dialog state: loads collaborators when opened, invites and removes
 * them (owner only, enforced by the API too) and copies the workspace link.
 */
export function useShareDialog(
  projectId: string,
  initialIsOwner: boolean
): ShareDialog {
  const [isOpen, setIsOpen] = useState(false)
  const [isOwner, setIsOwner] = useState(initialIsOwner)
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [isInviting, setIsInviting] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(copiedTimer.current), [])

  const collaboratorsUrl = `/api/projects/${encodeURIComponent(projectId)}/collaborators`

  async function load() {
    setIsLoading(true)
    setError(null)
    try {
      const list = readCollaboratorList(
        await requestApi(collaboratorsUrl, { method: "GET" })
      )
      setCollaborators(list.collaborators)
      setIsOwner(list.isOwner)
    } catch (loadError) {
      setError(errorMessage(loadError))
    } finally {
      setIsLoading(false)
    }
  }

  function open() {
    setIsOpen(true)
    setEmail("")
    void load()
  }

  function close() {
    setIsOpen(false)
  }

  async function invite(event: FormEvent) {
    event.preventDefault()
    if (!isOwner || isInviting || email.trim() === "") return
    setIsInviting(true)
    setError(null)
    try {
      const collaborator = readCollaborator(
        await requestApi(collaboratorsUrl, {
          method: "POST",
          body: { email: email.trim() },
        })
      )
      setCollaborators((current) => [...current, collaborator])
      setEmail("")
    } catch (inviteError) {
      setError(errorMessage(inviteError))
    } finally {
      setIsInviting(false)
    }
  }

  async function remove(collaborator: Collaborator) {
    if (!isOwner || removingId) return
    setRemovingId(collaborator.id)
    setError(null)
    try {
      await requestApi(
        `${collaboratorsUrl}/${encodeURIComponent(collaborator.id)}`,
        { method: "DELETE" }
      )
      setCollaborators((current) =>
        current.filter((item) => item.id !== collaborator.id)
      )
    } catch (removeError) {
      setError(errorMessage(removeError))
    } finally {
      setRemovingId(null)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        new URL(workspacePath(projectId), window.location.origin).href
      )
    } catch {
      setError("Could not copy the link")
      return
    }
    setCopied(true)
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
  }

  return {
    isOpen,
    isOwner,
    collaborators,
    isLoading,
    error,
    email,
    isInviting,
    removingId,
    copied,
    setEmail,
    open,
    close,
    invite,
    remove,
    copyLink,
  }
}
