"use client"

import { useEffect, useState } from "react"

export interface SpecContent {
  markdown: string | null
  isLoading: boolean
  error: string | null
}

interface ContentResult {
  url: string
  markdown: string | null
  error: string | null
}

/** Reads the API's `{ error }` message from a failed response, if any. */
async function errorMessage(response: Response): Promise<string> {
  const data: unknown = await response.json().catch(() => null)
  if (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof data.error === "string"
  ) {
    return data.error
  }
  return `Request failed (${response.status})`
}

async function readSpecMarkdown(
  url: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(url, { signal, cache: "no-store" })
  if (!response.ok) throw new Error(await errorMessage(response))
  return response.text()
}

/**
 * Fetches a spec's Markdown through the download endpoint (never from Blob).
 * The content lives only in this hook's state, so it is dropped as soon as
 * the component using it unmounts (the preview dialog closing).
 */
export function useSpecContent(url: string): SpecContent {
  const [result, setResult] = useState<ContentResult | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    readSpecMarkdown(url, controller.signal).then(
      (markdown) => setResult({ url, markdown, error: null }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setResult({
          url,
          markdown: null,
          error: error instanceof Error ? error.message : "Could not load the spec",
        })
      },
    )
    return () => controller.abort()
  }, [url])

  const current = result?.url === url ? result : null
  return {
    markdown: current?.markdown ?? null,
    isLoading: current === null,
    error: current?.error ?? null,
  }
}
