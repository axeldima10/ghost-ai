// Hands a "how to start" choice from the projects home to the new project's
// workspace: the prompt typed in "Describe a system" (sent to the AI once the
// room is ready) or a starter template (imported once the canvas has loaded).
// Kept in sessionStorage for this tab only, keyed by project ID, and removed
// as soon as the workspace uses it. Nothing is stored on the server.

import { aiModelIdSchema, isAiEffort, type AiRunChoice } from "@/lib/ai-providers"

/** What the workspace should do first in a project created from the home. */
export type PendingStart =
  /**
   * `choice`: the model and effort picked on the home (spec 45a), sent with
   * the first design run; the server checks it like any other.
   */
  | { kind: "prompt"; prompt: string; choice?: AiRunChoice }
  | { kind: "template"; templateId: string }

const KEY_PREFIX = "ghost-pending-start:"
const listeners = new Set<() => void>()

function keyOf(projectId: string): string {
  return `${KEY_PREFIX}${projectId}`
}

function notify() {
  for (const listener of listeners) listener()
}

export function savePendingStart(projectId: string, start: PendingStart) {
  try {
    sessionStorage.setItem(keyOf(projectId), JSON.stringify(start))
  } catch {
    // Storage unavailable (private mode, quota): the project still opens,
    // only without the first step.
  }
  notify()
}

export function clearPendingStart(projectId: string) {
  try {
    sessionStorage.removeItem(keyOf(projectId))
  } catch {
    // Nothing to clear.
  }
  notify()
}

/** For `useSyncExternalStore`: the raw stored value (a stable string). */
export function readPendingStartRaw(projectId: string): string | null {
  try {
    return sessionStorage.getItem(keyOf(projectId))
  } catch {
    return null
  }
}

export function subscribePendingStart(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A stored choice, or nothing when it is not one (the defaults then apply). */
function parseChoice(value: unknown): { choice?: AiRunChoice } {
  if (typeof value !== "object" || value === null) return {}
  const { modelId, effort } = value as Record<string, unknown>
  const id = aiModelIdSchema.safeParse(modelId)
  if (!id.success || !(effort === null || isAiEffort(effort))) return {}
  return { choice: { modelId: id.data, effort } }
}

/** Parses a stored value; anything unexpected counts as nothing pending. */
export function parsePendingStart(raw: string | null): PendingStart | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) return null
    const record = value as Record<string, unknown>
    if (
      record.kind === "prompt" &&
      typeof record.prompt === "string" &&
      record.prompt.trim() !== ""
    ) {
      return { kind: "prompt", prompt: record.prompt, ...parseChoice(record.choice) }
    }
    if (record.kind === "template" && typeof record.templateId === "string") {
      return { kind: "template", templateId: record.templateId }
    }
  } catch {
    // Not JSON.
  }
  return null
}

// The template picked on the public home page (spec 52): no project exists
// yet, so it waits under its own key until the visitor has signed up and the
// projects home opens it.

const LANDING_TEMPLATE_KEY = "ghost-landing-template"

/** Keeps the picked template for after sign-up, or forgets the last one. */
export function saveLandingTemplate(templateId: string | null) {
  try {
    if (templateId) sessionStorage.setItem(LANDING_TEMPLATE_KEY, templateId)
    else sessionStorage.removeItem(LANDING_TEMPLATE_KEY)
  } catch {
    // Storage unavailable: sign-up still works, only without the template.
  }
}

/** The template waiting to be opened, once: reading it removes it. */
export function takeLandingTemplate(): string | null {
  try {
    const templateId = sessionStorage.getItem(LANDING_TEMPLATE_KEY)
    sessionStorage.removeItem(LANDING_TEMPLATE_KEY)
    return templateId
  } catch {
    return null
  }
}
