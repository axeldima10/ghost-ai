// Client URLs of the build pack routes (spec 46).

/** `GET` lists a project's build packs (metadata only). */
export function projectBuildPacksUrl(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/build-packs`
}

/** `GET` the last pack's answers, to prefill the questionnaire. */
export function latestBuildPackAnswersUrl(projectId: string): string {
  return `${projectBuildPacksUrl(projectId)}/latest-answers`
}

/** `GET` streams one pack as a zip attachment. */
export function buildPackDownloadUrl(projectId: string, packId: string): string {
  return `${projectBuildPacksUrl(projectId)}/${encodeURIComponent(packId)}/download`
}

/** `GET` lists a pack's files, or with `path` returns one of them as Markdown. */
export function buildPackFilesUrl(projectId: string, packId: string, path?: string): string {
  const base = `${projectBuildPacksUrl(projectId)}/${encodeURIComponent(packId)}/files`
  return path === undefined ? base : `${base}?path=${encodeURIComponent(path)}`
}
