import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate"

// A build pack as one zip (spec 46), files at their paths inside it. Built
// by the task, read by the download and preview routes. No `server-only`.

export interface BuildPackFile {
  /** Path inside the pack, such as `context/feature-specs/01-project-setup.md`. */
  path: string
  /** Markdown content. */
  content: string
}

/**
 * A path the pack may hold: relative, `/`-separated, Markdown, no `..`,
 * no empty or hidden segment.
 */
export function isBuildPackPath(path: string): boolean {
  if (path.length === 0 || path.length > 200 || !path.endsWith(".md")) return false
  return path
    .split("/")
    .every((segment) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment) && segment !== "..")
}

/** Zips the files (deflate), in the given order. */
export function zipBuildPack(files: readonly BuildPackFile[]): Uint8Array {
  const entries: Zippable = {}
  for (const file of files) {
    if (!isBuildPackPath(file.path)) throw new Error(`Invalid build pack path: ${file.path}`)
    if (file.path in entries) throw new Error(`Duplicate build pack path: ${file.path}`)
    entries[file.path] = [strToU8(file.content), { level: 6 }]
  }
  return zipSync(entries)
}

/** The Markdown files a zip holds, in the zip's order. */
export function listBuildPackFiles(zip: Uint8Array): string[] {
  const paths: string[] = []
  // The filter sees every entry and decompresses none.
  unzipSync(zip, {
    filter: (file) => {
      if (isBuildPackPath(file.name)) paths.push(file.name)
      return false
    },
  })
  return paths
}

/** One file of the zip as text, or null when it does not hold it. */
export function readBuildPackFile(zip: Uint8Array, path: string): string | null {
  if (!isBuildPackPath(path)) return null
  const entries = unzipSync(zip, { filter: (file) => file.name === path })
  const data = entries[path]
  return data ? strFromU8(data) : null
}

/** Every file of the zip, for checks. */
export function unzipBuildPack(zip: Uint8Array): BuildPackFile[] {
  const entries = unzipSync(zip)
  return Object.entries(entries).map(([path, data]) => ({ path, content: strFromU8(data) }))
}
