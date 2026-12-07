"use client"

import { useRef, useState } from "react"

import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

import type { AiRunChoice } from "@/lib/ai-providers"
import { requestFailure } from "@/lib/api-client"
import { workspacePath } from "@/lib/editor-routes"
import { savePendingStart } from "@/lib/pending-start"
import {
  isIdCollision,
  isUnconfirmedFailure,
  ownsProject,
  postProject,
} from "@/lib/project-create"
import { nameFromPrompt } from "@/lib/prompt-project-name"
import { createRoomSuffix, toProjectRoomId } from "@/lib/project-slug"

export interface PromptProject {
  isCreating: boolean
  /** Translated message for the last failed attempt. */
  error: string | null
  clearError: () => void
  /**
   * Creates a project named after the prompt's first words, then opens its
   * workspace, where the prompt is sent to the AI (`PendingStart`) with
   * `choice`, the model and effort picked on the home (spec 45a).
   */
  create: (prompt: string, choice?: AiRunChoice | null) => Promise<void>
}

/**
 * The home's "Describe a system" flow, on the same create requests as the
 * Create dialog (`lib/project-create.ts`). A create whose answer was lost is
 * reconciled on the next attempt with the same name, so retrying never makes
 * a second project.
 */
export function usePromptProject(): PromptProject {
  const t = useTranslations()
  const router = useRouter()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Room ID of a create whose outcome is unknown, with the name it used. */
  const unconfirmed = useRef<{ name: string; roomId: string } | null>(null)

  /** The model and effort the first run uses (spec 45a). */
  const runChoice = useRef<AiRunChoice | null>(null)

  function open(projectId: string, prompt: string) {
    unconfirmed.current = null
    savePendingStart(projectId, {
      kind: "prompt",
      prompt,
      ...(runChoice.current ? { choice: runChoice.current } : {}),
    })
    router.push(workspacePath(projectId))
  }

  async function createOnce(name: string, prompt: string) {
    const previous = unconfirmed.current
    if (previous?.name === name) {
      if (await ownsProject(previous.roomId)) {
        open(previous.roomId, prompt)
        return
      }
    }

    // Retry once on an ID collision, with a fresh suffix.
    for (let attempt = 0; ; attempt++) {
      const roomId =
        previous?.name === name && attempt === 0
          ? previous.roomId
          : toProjectRoomId(name, createRoomSuffix())
      try {
        open(await postProject(name, roomId), prompt)
        return
      } catch (caught) {
        if (isIdCollision(caught) && attempt === 0) continue
        unconfirmed.current = isUnconfirmedFailure(caught)
          ? { name, roomId }
          : null
        throw caught
      }
    }
  }

  async function create(prompt: string, choice?: AiRunChoice | null) {
    const trimmed = prompt.trim()
    if (!trimmed || isCreating) return
    runChoice.current = choice ?? null

    // Names without Latin letters or digits have no slug: use a default name.
    const fromPrompt = nameFromPrompt(trimmed)
    const name = toProjectRoomId(fromPrompt, "x")
      ? fromPrompt
      : t("home.prompt.untitledName")

    setIsCreating(true)
    setError(null)
    try {
      await createOnce(name, trimmed)
      // Stays "creating" while the workspace loads; this page unmounts.
    } catch (caught) {
      const failure = requestFailure(caught)
      setError(
        failure === "network"
          ? t("common.errors.network")
          : failure === "unexpected"
            ? t("common.errors.unexpected")
            : t("home.prompt.failed"),
      )
      setIsCreating(false)
    }
  }

  return {
    isCreating,
    error,
    clearError: () => setError(null),
    create,
  }
}
