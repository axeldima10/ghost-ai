"use client"

import { useState, type ReactNode, type Ref } from "react"

import {
  ClientSideSuspense,
  LiveblocksProvider,
  RoomProvider,
  useErrorListener,
} from "@liveblocks/react/suspense"

import { CanvasErrorBoundary } from "@/components/editor/canvas-error-boundary"
import { CanvasError, CanvasLoading } from "@/components/editor/canvas-status"
import {
  CollaborativeCanvas,
  type CollaborativeCanvasHandle,
} from "@/components/editor/collaborative-canvas"
import type { SaveStatus } from "@/hooks/use-canvas-autosave"

interface CanvasRoomProps {
  /** The project ID, which is also the Liveblocks room ID. */
  roomId: string
  /** Receives the canvas controls once the room has loaded. */
  canvasRef?: Ref<CollaborativeCanvasHandle>
  /** Called whenever the save status changes; null while saving is blocked. */
  onSaveStatusChange?: (status: SaveStatus | null) => void
}

/** Connects to the project's Liveblocks room and renders the shared canvas. */
export function CanvasRoom({
  roomId,
  canvasRef,
  onSaveStatusChange,
}: CanvasRoomProps) {
  return (
    <LiveblocksProvider authEndpoint="/api/liveblocks-auth">
      <RoomProvider
        id={roomId}
        initialPresence={{ cursor: null, thinking: false }}
      >
        <CanvasErrorBoundary fallback={<CanvasError />}>
          <RoomConnectionGuard>
            <ClientSideSuspense fallback={<CanvasLoading />}>
              <CollaborativeCanvas
                projectId={roomId}
                ref={canvasRef}
                onSaveStatusChange={onSaveStatusChange}
              />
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
