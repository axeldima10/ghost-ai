"use client"

import { useState, type ReactNode, type Ref } from "react"

import {
  ClientSideSuspense,
  LiveblocksProvider,
  RoomProvider,
  useErrorListener,
} from "@liveblocks/react/suspense"

import { AiActivityProvider } from "@/components/editor/ai-activity"
import { CanvasErrorBoundary } from "@/components/editor/canvas-error-boundary"
import { DesignFeedListener } from "@/components/editor/project-designs"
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
  /**
   * Room-aware UI rendered beside the canvas (the AI sidebar). It is inside
   * the room but outside the canvas's loading and error states, so it stays
   * usable while the canvas loads or if the connection fails.
   */
  children?: ReactNode
  /** Overlays inside the canvas (play mode, spec 47). */
  canvasOverlay?: ReactNode
}

/**
 * Connects to the project's Liveblocks room and renders the shared canvas,
 * plus `children`, all sharing the room's AI activity (`AiActivityProvider`).
 */
export function CanvasRoom({
  roomId,
  canvasRef,
  onSaveStatusChange,
  children,
  canvasOverlay,
}: CanvasRoomProps) {
  return (
    // The Liveblocks badge (111×38px, 12px from the corner) goes bottom-left;
    // the bottom-left chrome sits above it (`bottom-16`), clear of the
    // help button in the bottom-right.
    <LiveblocksProvider
      authEndpoint="/api/liveblocks-auth"
      badgeLocation="bottom-left"
    >
      <RoomProvider
        id={roomId}
        initialPresence={{ cursor: null, thinking: false }}
      >
        <AiActivityProvider>
          <DesignFeedListener />
          <CanvasErrorBoundary fallback={<CanvasError />}>
            <RoomConnectionGuard>
              <ClientSideSuspense fallback={<CanvasLoading />}>
                <CollaborativeCanvas
                  projectId={roomId}
                  ref={canvasRef}
                  onSaveStatusChange={onSaveStatusChange}
                >
                  {canvasOverlay}
                </CollaborativeCanvas>
              </ClientSideSuspense>
            </RoomConnectionGuard>
          </CanvasErrorBoundary>
          {children}
        </AiActivityProvider>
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
