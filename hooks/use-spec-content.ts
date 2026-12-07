"use client"

import { useEffect, useState } from "react"

/** Why the content could not be read; the UI words it (`specs.preview`). */
export type SpecContentError = "notFound" | "failed"

export interface SpecContent {
  markdown: string | null
  isLoading: boolean
  error: SpecContentError | null
}

interface ContentResult {
  url: string
  markdown: string | null
  error: SpecContentError | null
}

class SpecNotFoundError extends Error {}

async function readSpecMarkdown(
  url: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(url, { signal, cache: "no-store" })
  if (response.status === 404) throw new SpecNotFoundError()
  if (!response.ok) throw new Error(`Spec download failed (${response.status})`)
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
          error: error instanceof SpecNotFoundError ? "notFound" : "failed",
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
