"use client"

import { UserButton } from "@clerk/nextjs"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { useCollaborators, type Collaborator } from "@/hooks/use-collaborators"

/** Collaborators shown before the rest collapse into a +N chip. */
const MAX_VISIBLE_AVATARS = 5

// Same size as the collaborator avatars (`size-8`), so the group lines up.
const USER_BUTTON_APPEARANCE = {
  elements: { userButtonAvatarBox: "size-8" },
}

// A thin ring in the surface color separates overlapping avatars and keeps
// them readable on the dark canvas.
const AVATAR_RING = "ring-2 ring-surface"

/** First letters of the first two words of a name, e.g. "Ada Lovelace" → "AL". */
function getInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")
  return initials || "?"
}

/**
 * Who is in the room, in the canvas's top-right corner: other participants as
 * a display-only avatar stack, then the signed-in user's Clerk UserButton.
 */
export function PresenceAvatars() {
  const collaborators = useCollaborators()
  const visible = collaborators.slice(0, MAX_VISIBLE_AVATARS)
  const overflow = collaborators.length - visible.length

  return (
    <div className="absolute top-4 right-4 z-20 flex items-center gap-2 rounded-full border border-surface-border bg-surface/90 p-1.5 shadow-lg backdrop-blur">
      {collaborators.length > 0 && (
        <>
          <ul
            aria-label={`${collaborators.length} other ${collaborators.length === 1 ? "person" : "people"} in this project`}
            className="flex items-center -space-x-2"
          >
            {visible.map((collaborator) => (
              <li key={collaborator.connectionId}>
                <CollaboratorAvatar collaborator={collaborator} />
              </li>
            ))}
            {overflow > 0 && (
              <li
                className={`relative flex size-8 items-center justify-center rounded-full bg-subtle text-xs font-medium text-copy-secondary ${AVATAR_RING}`}
                aria-label={`${overflow} more`}
              >
                +{overflow}
              </li>
            )}
          </ul>
          <div
            aria-hidden
            className="h-6 w-px shrink-0 bg-surface-border"
          />
        </>
      )}
      <div className="flex size-8 items-center justify-center">
        <UserButton appearance={USER_BUTTON_APPEARANCE} />
      </div>
    </div>
  )
}

function CollaboratorAvatar({ collaborator }: { collaborator: Collaborator }) {
  return (
    <Avatar className={AVATAR_RING} title={collaborator.name}>
      {collaborator.avatar && (
        <AvatarImage src={collaborator.avatar} alt={collaborator.name} />
      )}
      <AvatarFallback
        className="text-xs font-semibold text-page"
        style={{ backgroundColor: collaborator.color }}
      >
        {getInitials(collaborator.name)}
      </AvatarFallback>
    </Avatar>
  )
}
