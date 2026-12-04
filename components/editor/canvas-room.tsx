"use client"

import { useState, type ReactNode } from "react"

import {
  ClientSideSuspense,
  LiveblocksProvider,
  RoomProvider,
  useErrorListener,
} from "@liveblocks/react/suspense"

import { CanvasErrorBoundary } from "@/components/editor/canvas-error-boundary"
import { CanvasError, CanvasLoading } from "@/components/editor/canvas-status"
import { CollaborativeCanvas } from "@/components/editor/collaborative-canvas"

interface CanvasRoomProps {
  /** The project ID, which is also the Liveblocks room ID. */
  roomId: string
}

/** Connects to the project's Liveblocks room and renders the shared canvas. */
export function CanvasRoom({ roomId }: CanvasRoomProps) {
  return (
    <LiveblocksProvider authEndpoint="/api/liveblocks-auth">
      <RoomProvider
        id={roomId}
        initialPresence={{ cursor: null, isThinking: false }}
      >
        <CanvasErrorBoundary fallback={<CanvasError />}>
          <RoomConnectionGuard>
            <ClientSideSuspense fallback={<CanvasLoading />}>
              <CollaborativeCanvas />
            </ClientSideSuspense>
          </RoomConnectionGuard>
        </CanvasErrorBoundary>
      </RoomProvider>
    </LiveblocksProvider>
  )
}

/**
 * Shows the error state when the room refuses the connection (auth failure,
 * no access, room full). Those errors are reported to listeners rather than
 * thrown, so the suspended canvas would otherwise keep loading forever.
 */
function RoomConnectionGuard({ children }: { children: ReactNode }) {
  const [hasConnectionError, setHasConnectionError] = useState(false)

  useErrorListener((error) => {
    if (error.context.type === "ROOM_CONNECTION_ERROR") {
      setHasConnectionError(true)
    }
  })

  return hasConnectionError ? <CanvasError /> : children
}
