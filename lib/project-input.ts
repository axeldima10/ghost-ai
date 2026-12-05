import { parseCanvasSnapshot } from "@/lib/canvas-snapshot"
import { isProjectRoomId } from "@/lib/project-slug"
import type { CanvasSnapshot } from "@/types/canvas"

export const DEFAULT_PROJECT_NAME = "Untitled Project"

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Reads a JSON object body. An empty body counts as `{}`. */
export async function readJsonObject(
  request: Request,
  maxLength?: number,
): Promise<ParseResult<Record<string, unknown>>> {
  const text = await request.text()
  if (maxLength !== undefined && text.length > maxLength) {
    return { ok: false, error: "Request body is too large" }
  }
  if (text.trim() === "") return { ok: true, value: {} }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return { ok: false, error: "Request body must be valid JSON" }
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object" }
  }
  return { ok: true, value: body as Record<string, unknown> }
}

export interface CreateProjectInput {
  name: string
  /** Client-chosen project / room ID; the database generates one when absent. */
  id?: string
}

/**
 * Create: `name` is optional; missing or blank becomes the default name.
 * `id` is optional and must be a room ID (see `isProjectRoomId`).
 */
export async function parseCreateProjectInput(
  request: Request,
): Promise<ParseResult<CreateProjectInput>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { name, id } = body.value
  if (name !== undefined && name !== null && typeof name !== "string") {
    return { ok: false, error: "`name` must be a string" }
  }
  if (id !== undefined && (typeof id !== "string" || !isProjectRoomId(id))) {
    return {
      ok: false,
      error:
        "`id` must be lowercase letters and digits in hyphen-separated groups, at most 64 characters",
    }
  }
  return {
    ok: true,
    value: { name: name?.trim() || DEFAULT_PROJECT_NAME, ...(id && { id }) },
  }
}

/** Longest email address allowed by RFC 5321. */
const MAX_EMAIL_LENGTH = 254
/** One `@`, no whitespace, and a dot in the domain: enough to catch typos. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Invite: `email` is required; returned trimmed and lowercased. */
export async function parseInviteCollaboratorInput(
  request: Request,
): Promise<ParseResult<{ email: string }>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { email } = body.value
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (
    normalized.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(normalized)
  ) {
    return { ok: false, error: "`email` must be a valid email address" }
  }
  return { ok: true, value: { email: normalized } }
}

/** Rename: `name` is required and must not be blank. */
export async function parseRenameProjectInput(
  request: Request,
): Promise<ParseResult<{ name: string }>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { name } = body.value
  if (typeof name !== "string" || name.trim() === "") {
    return { ok: false, error: "`name` must be a non-empty string" }
  }
  return { ok: true, value: { name: name.trim() } }
}

/**
 * Liveblocks auth: `room` is required. The Liveblocks client sends it as
 * `{ room }`; the room ID is the project ID.
 */
export async function parseLiveblocksAuthInput(
  request: Request,
): Promise<ParseResult<{ room: string }>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { room } = body.value
  if (typeof room !== "string" || room.trim() === "") {
    return { ok: false, error: "`room` must be a non-empty string" }
  }
  return { ok: true, value: { room } }
}

/** Largest canvas save body, kept under the hosting platform's request limit. */
const MAX_CANVAS_BODY_LENGTH = 4_000_000

/**
 * Canvas save: `{ nodes, edges }`, validated as a canvas snapshot. Only the
 * persisted fields of each node and edge are kept.
 */
export async function parseSaveCanvasInput(
  request: Request,
): Promise<ParseResult<CanvasSnapshot>> {
  const body = await readJsonObject(request, MAX_CANVAS_BODY_LENGTH)
  if (!body.ok) return body

  const snapshot = parseCanvasSnapshot(body.value)
  if (!snapshot) {
    return {
      ok: false,
      error: "Body must be `{ nodes, edges }` holding valid canvas nodes and edges",
    }
  }
  return { ok: true, value: snapshot }
}
