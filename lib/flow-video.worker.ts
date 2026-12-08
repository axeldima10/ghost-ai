/// <reference lib="webworker" />

import {
  encodeFlowVideo,
  type VideoWorkerRequest,
  type VideoWorkerResponse,
} from "@/lib/flow-video"

/**
 * The animated export off the main thread (spec 47): draws the frames on an
 * `OffscreenCanvas` and encodes them. Cancelling terminates the worker.
 */

const scope = self as unknown as DedicatedWorkerGlobalScope

function post(message: VideoWorkerResponse) {
  scope.postMessage(message)
}

scope.onmessage = async (event: MessageEvent<VideoWorkerRequest>) => {
  if (event.data.type !== "start") return
  const { scene } = event.data
  try {
    const canvas = new OffscreenCanvas(scene.width, scene.height)
    const ctx = canvas.getContext("2d", { willReadFrequently: scene.format === "gif" })
    if (!ctx) throw new Error("No 2D context in the worker")
    const blob = await encodeFlowVideo(
      scene,
      { canvas, ctx },
      {
        onProgress: (fraction) => post({ type: "progress", fraction }),
        isCancelled: () => false,
      },
    )
    post({ type: "done", blob })
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) })
  }
}
