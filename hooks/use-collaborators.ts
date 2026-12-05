"use client"

import { useAuth } from "@clerk/nextjs"
import { useOthers } from "@liveblocks/react/suspense"

import type { CollaboratorInfo } from "@/liveblocks.config"

/** Another participant in the room, as shown in the avatar group. */
export interface Collaborator extends CollaboratorInfo {
  connectionId: number
}

/** Same connections in the same order; user info never changes per session. */
function isSameCollaboratorList(a: Collaborator[], b: Collaborator[]) {
  return (
    a.length === b.length &&
    a.every((item, index) => item.connectionId === b[index].connectionId)
  )
}

/**
 * The Clerk user ID of the signed-in user, which is also their Liveblocks
 * user ID (`POST /api/liveblocks-auth` issues sessions under it).
 */
export function useCurrentUserId(): string | null {
  return useAuth().userId ?? null
}

/**
 * Everyone else in the room: Liveblocks presence entries whose user ID is not
 * the current Clerk user's. Re-renders only when people join or leave, not on
 * cursor moves.
 */
export function useCollaborators(): Collaborator[] {
  const currentUserId = useCurrentUserId()

  return useOthers(
    (others) =>
      others
        .filter((other) => currentUserId !== null && other.id !== currentUserId)
        .map((other) => ({ connectionId: other.connectionId, ...other.info })),
    isSameCollaboratorList,
  )
}
