import type { BuildPackAnswers, BuildPackLayout } from "@/lib/build-pack-input"

/** A build pack as listed to the client: metadata only, no content or URL. */
export interface BuildPackSummary {
  id: string
  layout: BuildPackLayout
  fileCount: number
  /** ISO 8601 timestamp. */
  createdAt: string
  /** Download file name, `{project-slug}-build-pack-{yyyy-mm-dd}.zip`. */
  fileName: string
}

/** Response of `GET /api/projects/[projectId]/build-packs`. */
export interface BuildPackList {
  buildPacks: BuildPackSummary[]
}

/** Response of `GET /api/projects/[projectId]/build-packs/latest-answers`. */
export interface LatestBuildPackAnswers {
  answers: BuildPackAnswers | null
}

/** Response of `GET …/build-packs/[packId]/files` without `path`. */
export interface BuildPackFileList {
  files: string[]
}
