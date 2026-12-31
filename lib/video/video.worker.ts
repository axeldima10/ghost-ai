/// <reference lib="webworker" />

import { runVideoJob, type VideoJob, type VideoWorkerResponse } from "@/lib/video/job"

/** The export off the main thread (spec 49). Cancelling terminates the worker. */

const scope = self as unknown as DedicatedWorkerGlobalScope

function post(message: VideoWorkerResponse) {
  scope.postMessage(message)
}

scope.onmessage = async (event: MessageEvent<VideoJob>) => {
  try {
    const blob = await runVideoJob(event.data, (width, height) => new OffscreenCanvas(width, height), {
      onProgress: (fraction) => post({ type: "progress", fraction }),
      isCancelled: () => false,
    })
    post({ type: "done", blob })
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) })
  }
}
