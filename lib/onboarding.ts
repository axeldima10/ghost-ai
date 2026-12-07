/**
 * First-run guidance state (spec 43): whether this user has seen (or
 * skipped) the workspace coach marks, stored per user in this browser's
 * localStorage. Nothing is sent anywhere.
 */

const COACH_MARKS_KEY_PREFIX = "ghost-coach-marks-"

function keyOf(userId: string): string {
  return `${COACH_MARKS_KEY_PREFIX}${userId}`
}

export function hasSeenCoachMarks(userId: string): boolean {
  try {
    return window.localStorage.getItem(keyOf(userId)) !== null
  } catch {
    // Storage unavailable: never nag.
    return true
  }
}

export function markCoachMarksSeen(userId: string) {
  try {
    window.localStorage.setItem(keyOf(userId), "seen")
  } catch {
    // Storage unavailable: they show again next visit at worst.
  }
}
