// Hands a "how to start" choice from the projects home to the new project's
// workspace: the prompt typed in "Describe a system" (sent to the AI once the
// room is ready) or a starter template (imported once the canvas has loaded).
// Kept in sessionStorage for this tab only, keyed by project ID, and removed
// as soon as the workspace uses it. Nothing is stored on the server.

/** What the workspace should do first in a project created from the home. */
export type PendingStart =
  | { kind: "prompt"; prompt: string }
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
      return { kind: "prompt", prompt: record.prompt }
    }
    if (record.kind === "template" && typeof record.templateId === "string") {
      return { kind: "template", templateId: record.templateId }
    }
  } catch {
    // Not JSON.
  }
  return null
}
