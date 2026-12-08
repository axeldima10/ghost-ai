"use client"

import { useEffect, useState } from "react"

import { buildPackFilesUrl } from "@/lib/build-pack-routes"

// The preview's data (spec 46): a pack's file list and one file's Markdown,
// read through the files route (never from Blob). Kept only while the
// preview is mounted.

/** Why something could not be read; the UI words it (`buildPacks.previewDialog`). */
export type BuildPackReadError = "notFound" | "failed"

class NotFoundError extends Error {}

async function fetchOk(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal, cache: "no-store" })
  if (response.status === 404) throw new NotFoundError()
  if (!response.ok) throw new Error(`Build pack request failed (${response.status})`)
  return response
}

function readError(error: unknown): BuildPackReadError {
  return error instanceof NotFoundError ? "notFound" : "failed"
}

interface Loaded<T> {
  url: string
  value: T | null
  error: BuildPackReadError | null
}

function useFetched<T>(url: string | null, read: (response: Response) => Promise<T>) {
  const [result, setResult] = useState<Loaded<T> | null>(null)

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetchOk(url, controller.signal)
      .then(read)
      .then(
        (value) => setResult({ url, value, error: null }),
        (error: unknown) => {
          if (!controller.signal.aborted) setResult({ url, value: null, error: readError(error) })
        },
      )
    return () => controller.abort()
  }, [url, read])

  const current = url && result?.url === url ? result : null
  return { value: current?.value ?? null, isLoading: url !== null && current === null, error: current?.error ?? null }
}

async function readFileList(response: Response): Promise<string[]> {
  const data: unknown = await response.json()
  if (typeof data === "object" && data !== null) {
    const { files } = data as Record<string, unknown>
    if (Array.isArray(files) && files.every((file) => typeof file === "string")) return files
  }
  throw new Error("Unexpected file list")
}

function readText(response: Response): Promise<string> {
  return response.text()
}

/** The pack's files, in reading order. */
export function useBuildPackFileList(projectId: string, packId: string) {
  const { value, isLoading, error } = useFetched(buildPackFilesUrl(projectId, packId), readFileList)
  return { files: value, isLoading, error }
}

/** One file's Markdown; nothing is fetched while `path` is null. */
export function useBuildPackFile(projectId: string, packId: string, path: string | null) {
  const { value, isLoading, error } = useFetched(
    path === null ? null : buildPackFilesUrl(projectId, packId, path),
    readText,
  )
  return { markdown: value, isLoading, error }
}
