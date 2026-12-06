"use client"

import { ClientSideSuspense } from "@liveblocks/react/suspense"
import { useTranslations } from "next-intl"

import { UserMenu } from "@/components/shell/user-menu"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { useCollaborators, type Collaborator } from "@/hooks/use-collaborators"
import { getInitials } from "@/lib/initials"

/** Collaborators shown before the rest collapse into a +N chip. */
const MAX_VISIBLE_AVATARS = 4

// Same size as the collaborator avatars (`size-8`), so the group lines up.
const USER_BUTTON_APPEARANCE = {
  elements: { userButtonAvatarBox: "size-8" },
}

// A thin ring in the glass edge color separates overlapping avatars.
const AVATAR_RING = "ring-2 ring-elevated"

/**
 * Who is in the room, for the top-right island: other participants as a
 * display-only avatar stack (large screens; it waits for the room), then the
 * signed-in user's menu, which is there from the first paint.
 */
export function PresenceAvatars() {
  return (
    <div className="flex items-center gap-2">
      <ClientSideSuspense fallback={null}>
        <CollaboratorStack />
      </ClientSideSuspense>
      <div className="flex size-8 items-center justify-center">
        <UserMenu appearance={USER_BUTTON_APPEARANCE} />
      </div>
    </div>
  )
}

function CollaboratorStack() {
  const t = useTranslations("editor.presence")
  const collaborators = useCollaborators()
  const visible = collaborators.slice(0, MAX_VISIBLE_AVATARS)
  const overflow = collaborators.length - visible.length
  if (collaborators.length === 0) return null

  return (
    <ul
      aria-label={t("others", { count: collaborators.length })}
      className="flex items-center -space-x-2 max-lg:hidden"
    >
      {visible.map((collaborator) => (
        <li key={collaborator.connectionId}>
          <CollaboratorAvatar collaborator={collaborator} />
        </li>
      ))}
      {overflow > 0 && (
        <li
          className={`relative flex size-8 items-center justify-center rounded-full bg-subtle text-xs font-medium text-copy-secondary ${AVATAR_RING}`}
          aria-label={t("more", { count: overflow })}
        >
          +{overflow}
        </li>
      )}
    </ul>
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
