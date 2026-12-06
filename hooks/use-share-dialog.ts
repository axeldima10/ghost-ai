"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"

import { useTranslations } from "next-intl"

import {
  requestApi,
  requestFailure,
} from "@/lib/api-client"
import {
  readCollaborator,
  readCollaboratorList,
} from "@/lib/collaborator-response"
import { workspacePath } from "@/lib/editor-routes"
import type { Collaborator } from "@/types/collaborator"

/** How long the copy-link button shows that the link was copied. */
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

/**
 * Share dialog state: loads collaborators when opened, invites and removes
 * them (owner only, enforced by the API too) and copies the workspace link.
 */
export function useShareDialog(
  projectId: string,
  initialIsOwner: boolean
): ShareDialog {
  const t = useTranslations()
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

  /** Human wording for a failed request, in the current language. */
  function errorMessage(caught: unknown): string {
    switch (requestFailure(caught)) {
      case 400:
        return t("share.errors.invalidEmail")
      case 403:
        return t("share.errors.notOwner")
      case 404:
        return t("share.errors.notFound")
      case 409:
        return t("share.errors.alreadyInvited")
      case "network":
        return t("common.errors.network")
      case "unexpected":
        return t("common.errors.unexpected")
      default:
        return t("common.errors.generic")
    }
  }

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
      setError(t("share.errors.copyFailed"))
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
