/** Longest slug kept in a room ID, so IDs stay short and readable. */
const MAX_SLUG_LENGTH = 48
const SUFFIX_LENGTH = 6
const SUFFIX_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"

/**
 * A project / Liveblocks room ID: lowercase ASCII letters and digits in
 * hyphen-separated groups, at most 64 characters.
 */
export const PROJECT_ROOM_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const MAX_PROJECT_ROOM_ID_LENGTH = 64

/**
 * Turns a project name into a URL slug: lowercase ASCII letters and digits
 * separated by single hyphens. Returns "" when the name has no usable characters.
 */
export function toProjectSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** A short random suffix that keeps room IDs unique across equal names. */
export function createRoomSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SUFFIX_LENGTH))
  return Array.from(
    bytes,
    (byte) => SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length]
  ).join("")
}

/**
 * The room ID for a new project: its slugified name plus `suffix`. The project
 * ID and the Liveblocks room ID are this same value. Returns "" when the name
 * has no usable characters.
 */
export function toProjectRoomId(name: string, suffix: string): string {
  const slug = toProjectSlug(name)
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, "")
  return slug ? `${slug}-${suffix}` : ""
}

export function isProjectRoomId(value: string): boolean {
  return (
    value.length <= MAX_PROJECT_ROOM_ID_LENGTH &&
    PROJECT_ROOM_ID_PATTERN.test(value)
  )
}
