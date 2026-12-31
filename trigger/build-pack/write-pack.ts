import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai"

import type { BuildPackAnswers } from "@/lib/build-pack-input"
import {
  AGENTS_FILE,
  buildPackFilePaths,
  buildPackPlanSchema,
  buildProgressTracker,
  checkBuildPackPlan,
  collectToDefine,
  contextFilePath,
  featureSpecPath,
  notCoveredSection,
  type BuildPackPlan,
  type BuildPackPlanDraft,
} from "@/lib/build-pack-plan"
import type { BuildPackFile } from "@/lib/build-pack-zip"
import { isComponentNode } from "@/lib/canvas-nodes"
import type { Locale } from "@/lib/i18n/config"
import {
  agentsLldSection,
  contractsSection,
  lldPackFiles,
  staleDesignsSection,
  undesignedComponentNames,
  undesignedSection,
  type PackDesigns,
} from "@/lib/lld/pack"
import type { CanvasNode } from "@/types/canvas"

import {
  buildPackFileJobs,
  componentDisplayName,
  fileInstructions,
  filePrompt,
  planInstructions,
  planPrompt,
  type BuildPackFileJob,
  type BuildPackSources,
} from "./instructions"

// The build pack's generation core (spec 46), shared by the task and
// `npm run pack:check` (which runs it on a mock model): one structured plan
// call, then one call per file, then the sections written with code (the
// progress tracker and "Not covered yet").

/** The plan could not be made valid, even on the second attempt. */
export class BuildPackPlanError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`The build pack plan is invalid: ${problems.join(" ")}`)
    this.name = "BuildPackPlanError"
  }
}

/** The model left a file empty twice. */
export class BuildPackEmptyFileError extends Error {
  constructor(readonly path: string) {
    super(`The model left ${path} empty twice`)
    this.name = "BuildPackEmptyFileError"
  }
}

export type BuildPackProgress =
  | { phase: "planning" }
  /** `done` files written of `total` model-written files. */
  | { phase: "writing"; done: number; total: number }

export interface WriteBuildPackOptions {
  model: LanguageModel
  sources: BuildPackSources
  /** The canvas nodes (for the components the plan must cover). */
  nodes: readonly CanvasNode[]
  locale: Locale
  /**
   * The components' low-level designs (spec 53), or null: their files go in
   * the pack and each feature spec gets the contracts it builds.
   */
  designs?: PackDesigns | null
  signal?: AbortSignal
  onProgress?: (progress: BuildPackProgress) => void | Promise<void>
}

export interface GeneratedBuildPack {
  /** Every file, in the layout's reading order. */
  files: BuildPackFile[]
  plan: BuildPackPlan
  /** Canvas component IDs no feature builds. */
  uncovered: string[]
  /** How many "To define" items the progress tracker lists. */
  toDefineCount: number
}

/** Removes a code fence the model may have wrapped the whole file in. */
export function unwrapMarkdown(text: string): string {
  const trimmed = text.trim()
  const fenced = /^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/i.exec(trimmed)
  return (fenced ? fenced[1] : trimmed).trim()
}

async function requestPlan(
  options: WriteBuildPackOptions,
  problems: readonly string[],
): Promise<BuildPackPlanDraft | null> {
  try {
    const { output } = await generateText({
      model: options.model,
      instructions: planInstructions(options.locale),
      prompt: planPrompt(options.sources, problems),
      output: Output.object({ schema: buildPackPlanSchema }),
      abortSignal: options.signal,
    })
    return output
  } catch (error) {
    // Output that does not match the schema counts as a refused plan.
    if (NoObjectGeneratedError.isInstance(error)) return null
    throw error
  }
}

/** The plan, checked with code; one second attempt with the problems listed. */
async function makePlan(
  options: WriteBuildPackOptions,
  componentIds: readonly string[],
): Promise<{ plan: BuildPackPlan; uncovered: string[] }> {
  let problems: string[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    const draft = await requestPlan(options, problems)
    if (!draft) {
      problems = ["The answer did not match the plan schema."]
      continue
    }
    const check = checkBuildPackPlan(draft, componentIds)
    if (check.ok) return { plan: check.plan, uncovered: check.uncovered }
    problems = check.problems
  }
  throw new BuildPackPlanError(problems)
}

/** One file; an empty answer is retried once, then the run fails. */
async function writeFile(
  options: WriteBuildPackOptions,
  plan: BuildPackPlan,
  written: readonly BuildPackFile[],
  job: BuildPackFileJob,
): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await generateText({
      model: options.model,
      instructions: fileInstructions(options.locale),
      prompt: filePrompt(options.sources, plan, written, job, options.locale),
      abortSignal: options.signal,
    })
    const content = unwrapMarkdown(result.text)
    if (content) return content
  }
  throw new BuildPackEmptyFileError(job.path)
}

function appendSection(content: string, section: string): string {
  return section ? `${content.trimEnd()}\n\n${section.trimEnd()}\n` : `${content.trimEnd()}\n`
}

/**
 * Writes a whole pack: plan (4–20 features, checked), then each file in
 * order (context files, then features), each given the plan, the inputs and
 * the files already written. The progress tracker (every feature not
 * started, every "To define" item as an open question) and the overview's
 * "Not covered yet" are written with code.
 */
export async function writeBuildPack(options: WriteBuildPackOptions): Promise<GeneratedBuildPack> {
  const { locale, nodes, sources } = options
  const answers: BuildPackAnswers = sources.answers
  const layout = answers.layout
  const components = nodes.filter(isComponentNode)
  const componentIds = components.map((node) => node.id)

  await options.onProgress?.({ phase: "planning" })
  const { plan, uncovered } = await makePlan(options, componentIds)

  const jobs = buildPackFileJobs(layout, plan)
  const written: BuildPackFile[] = []
  for (const job of jobs) {
    await options.onProgress?.({ phase: "writing", done: written.length, total: jobs.length })
    const content = await writeFile(options, plan, written, job)
    written.push({ path: job.path, content })
  }
  await options.onProgress?.({ phase: "writing", done: written.length, total: jobs.length })

  const byId = new Map(components.map((node) => [node.id, node]))
  const notCovered = notCoveredSection(
    locale,
    uncovered.map((id) => {
      const node = byId.get(id)
      return node ? componentDisplayName(node) : id
    }),
  )
  const toDefine = collectToDefine(written)
  const files = new Map(written.map((file) => [file.path, file.content]))

  // Low-level designs (spec 53), written with code: each feature spec's
  // contracts, when to read the `lld` files, out-of-date designs, and the
  // components still without a design.
  const designs = options.designs ?? null
  const staleNote = designs ? staleDesignsSection(locale, designs) : ""
  const undesigned = designs ? undesignedComponentNames(designs.canvas, designs) : []
  if (designs) {
    for (const feature of plan.features) {
      const path = featureSpecPath(layout, feature)
      files.set(path, appendSection(files.get(path) ?? "", contractsSection(locale, layout, feature, designs)))
    }
    files.set(AGENTS_FILE, appendSection(files.get(AGENTS_FILE) ?? "", agentsLldSection(locale, layout, designs)))
  }

  if (layout === "split") {
    const overview = contextFilePath("project-overview")
    files.set(overview, appendSection(appendSection(files.get(overview) ?? "", staleNote), notCovered))
    const tracker = buildProgressTracker(locale, layout, plan, toDefine)
    files.set(contextFilePath("progress-tracker"), appendSection(tracker, undesignedSection(locale, undesigned)))
  } else {
    const agents = appendSection(appendSection(files.get(AGENTS_FILE) ?? "", staleNote), notCovered)
    const tracker = appendSection(buildProgressTracker(locale, layout, plan, toDefine, 2), undesignedSection(locale, undesigned, 2))
    files.set(AGENTS_FILE, appendSection(agents, tracker))
  }

  const ordered = buildPackFilePaths(layout, plan).map((path) => {
    const content = files.get(path)
    if (content === undefined) throw new Error(`The build pack is missing ${path}`)
    return { path, content: content.endsWith("\n") ? content : `${content}\n` }
  })
  const lld = designs ? lldPackFiles(layout, designs, locale) : []
  return { files: [...ordered, ...lld], plan, uncovered, toDefineCount: toDefine.length }
}
