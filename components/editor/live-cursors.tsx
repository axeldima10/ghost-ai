"use client"

import {
  shallow,
  useOther,
  useOthersConnectionIds,
} from "@liveblocks/react/suspense"
import { useViewport } from "@xyflow/react"
import { LoaderCircle } from "lucide-react"

import { useCurrentUserId } from "@/hooks/use-collaborators"

/**
 * Other participants' pointers over the canvas. Positions are stored in flow
 * coordinates and placed with the local viewport, so they land on the same
 * spot of the diagram whatever each person's pan and zoom. Must render inside
 * the React Flow provider, over the canvas.
 */
export function LiveCursors() {
  const connectionIds = useOthersConnectionIds()

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {connectionIds.map((connectionId) => (
        <LiveCursor key={connectionId} connectionId={connectionId} />
      ))}
    </div>
  )
}

/** One participant's cursor; re-renders only when that participant moves. */
function LiveCursor({ connectionId }: { connectionId: number }) {
  const currentUserId = useCurrentUserId()
  const { x: viewportX, y: viewportY, zoom } = useViewport()
  const other = useOther(
    connectionId,
    (user) => ({
      id: user.id,
      cursor: user.presence.cursor,
      // Missing or false both mean "not thinking".
      thinking: user.presence.thinking === true,
      name: user.info.name,
      color: user.info.color,
    }),
    shallow,
  )

  // Never the current user, even from another tab of theirs.
  if (other.id === currentUserId || !other.cursor) return null

  const left = other.cursor.x * zoom + viewportX
  const top = other.cursor.y * zoom + viewportY

  return (
    <div
      // 150 ms smoothing between position updates.
      className="absolute top-0 left-0 transition-transform duration-150 ease-out will-change-transform"
      style={{ transform: `translate(${left}px, ${top}px)` }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        className="drop-shadow"
        style={{ color: other.color }}
      >
        <path
          d="M1.5 1.5 L16 7.6 L9.6 9.6 L7.6 16 Z"
          fill="currentColor"
          stroke="var(--bg-base)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute top-4 left-4 flex max-w-40 items-center gap-1 rounded-full border border-white/25 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-page shadow-glass"
        style={{ backgroundColor: other.color }}
      >
        <span className="truncate">{other.name}</span>
        {other.thinking && (
          <LoaderCircle
            aria-hidden
            className="size-3 shrink-0 animate-spin"
          />
        )}
      </span>
    </div>
  )
}
