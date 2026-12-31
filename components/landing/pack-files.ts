import { AGENTS_FILE, BUILD_PACK_CONTEXT_FILES } from "@/lib/build-pack-plan"

/** A pack's real layout (`buildPackFilePaths`, split), with example specs. */
export const PACK_FILES = [
  AGENTS_FILE,
  "context/",
  ...BUILD_PACK_CONTEXT_FILES.map((file) => `  ${file}.md`),
  "  feature-specs/",
  "    01-project-setup.md",
  "    02-short-links.md",
]
