import {
  BUILD_PACK_QUESTIONS,
  type BuildPackAnswers,
  type BuildPackLayout,
  type BuildPackQuestion,
} from "@/lib/build-pack-input"
import {
  AGENTS_FILE,
  BUILD_PACK_CONTEXT_FILES,
  BUILD_PACK_MARKERS,
  MAX_BUILD_PACK_FEATURES,
  MIN_BUILD_PACK_FEATURES,
  contextFilePath,
  featureSpecPath,
  type BuildPackContextFile,
  type BuildPackFeature,
  type BuildPackPlan,
} from "@/lib/build-pack-plan"
import type { BuildPackFile } from "@/lib/build-pack-zip"
import { isComponentNode } from "@/lib/canvas-nodes"
import type { Locale } from "@/lib/i18n/config"
import { isComponentKind } from "@/lib/node-details"
import { componentKindName } from "@/lib/system-components"
import { technologyName } from "@/lib/technologies"
import type { CanvasNode } from "@/types/canvas"

// Prompts of build pack generation (spec 46): one plan call, then one call
// per file. Version 1 is high-level design only: low-level details the
// canvas does not give are "To define" lines, never invented (spec 48).

/** The inputs every call reads, already described as text. */
export interface BuildPackSources {
  projectName: string
  answers: BuildPackAnswers
  /** `describeCanvasForSpec` output. */
  canvas: string
  /** Canvas component IDs with their names, for the plan. */
  components: string
  /** `describeChatForSpec` output. */
  chat: string
  /** The project's latest technical spec, or null when there is none. */
  latestSpec: string | null
  /**
   * The components' low-level designs (spec 53, `describeDesignsForPack`);
   * absent or null when none is designed.
   */
  designs?: string | null
}

/** Longest part of the latest spec given to the model, in characters. */
const MAX_SPEC_CHARACTERS = 40_000

/** Most characters of already written files given to one call. */
const MAX_WRITTEN_CHARACTERS = 120_000

const LANGUAGE: Record<Locale, string> = {
  en: "English",
  fr: "French (français, with correct spelling and accents)",
}

/** English labels of the questionnaire's questions, for the prompt. */
const QUESTION_LABELS: Record<BuildPackQuestion, string> = {
  purpose: "What the product is for",
  users: "Who uses it and the expected scale",
  stack: "Preferred stack (frontend, backend, hosting)",
  scope: "What the first version must include and what can wait",
  constraints: "Constraints (budget, compliance, deadlines, existing systems)",
}

/** The rules every file of the pack follows. */
function packRules(locale: Locale): string {
  const { toDefine, assumed } = BUILD_PACK_MARKERS[locale]
  return `Rules for every file:
- Write the prose, titles and headings in ${LANGUAGE[locale]}. File names, paths, code identifiers and commands stay in English. Technology, product and protocol names stay exactly as they are (PostgreSQL, Redis, Kafka, gRPC), as do the component names from the canvas.
- No invented requirements: base everything on the canvas, the team's chat, the latest technical spec and the questionnaire answers. Do not add features, components or technologies nobody asked for.
- "${assumed}" is only for the system's scale and service targets that the user did not give but the design depends on: users, traffic, data volume, growth, latency and availability targets, retention. Write it on its own line, followed by the assumed value and why. Prefer the numbers already on the canvas (notes, connection notes, component details) and say where they come from; do not repeat an assumption in several files, refer to where it is stated.
- Never use "${assumed}" for implementation parameters or choices: timeouts, retries, buffer and pool sizes, batch sizes, ports, TTLs, cache sizes, partition and replica counts, rate limits, test coverage thresholds, versions, libraries, tools, frameworks, folder names. When one of them is needed and the inputs do not give it, it is a "${toDefine}" line.
- Components with a low-level design (listed under "Low-level designs") are designed down to their endpoints, entities, fields and messages: use those names and contracts exactly, refer to the component's design file, and never write "${toDefine}" for what its design gives. A design's open questions stay open questions.
- Apart from the designed components, this pack is high-level design only. Whenever a low-level detail is needed and the canvas or the inputs do not give it (data model fields, database schemas, API endpoints and payloads, message and event formats, configuration values, library choices not stated), write one line starting with "${toDefine}" saying what must be decided, and never invent it. One decision per line. When in doubt between "${assumed}" and "${toDefine}", use "${toDefine}".
- Use Markdown only: headings, short paragraphs, bullet and numbered lists, tables. Reply with the file's content only: no preamble, no closing remarks, and do not wrap the whole file in a code fence.`
}

/** The questionnaire answers as a list ("not answered" for the others). */
function describeAnswers(answers: BuildPackAnswers): string {
  const lines = BUILD_PACK_QUESTIONS.map(
    (question) => `- ${QUESTION_LABELS[question]}: ${answers[question] ?? "(not answered)"}`,
  )
  return [...lines, `- Pack layout: ${answers.layout}`].join("\n")
}

/** The shared inputs block. */
function describeSources(sources: BuildPackSources): string {
  const spec = sources.latestSpec
    ? sources.latestSpec.length > MAX_SPEC_CHARACTERS
      ? `${sources.latestSpec.slice(0, MAX_SPEC_CHARACTERS)}\n[… cut]`
      : sources.latestSpec
    : "(no technical spec has been generated yet)"
  return `Project name: ${sources.projectName}

Questionnaire answers:
${describeAnswers(sources.answers)}

Architecture canvas:
${sources.canvas}

Team chat:
${sources.chat}

Latest technical spec:
${spec}${sources.designs ? `

Low-level designs (one file per component in the pack; contracts listed):
${sources.designs}` : ""}`
}

/** Canvas components with their IDs, for the plan's `components`. */
export function describeComponentIds(nodes: readonly CanvasNode[]): string {
  const components = nodes.filter(isComponentNode)
  if (components.length === 0) return "- none"
  return components
    .map((node) => {
      const label = node.data.label.replace(/\s+/g, " ").trim()
      const kind = isComponentKind(node.data.kind) ? componentKindName(node.data.kind) : node.data.shape
      const tech = node.data.tech ? `, ${technologyName(node.data.tech)}` : ""
      return `- ${node.id}: ${label || "(unnamed)"} (${kind}${tech})`
    })
    .join("\n")
}

/**
 * How a component goes by in the "Not covered yet" list: its label (as on
 * the canvas, so in the team's language) and its technology. The English
 * kind name is used only for an unnamed component.
 */
export function componentDisplayName(node: CanvasNode): string {
  if (!isComponentNode(node)) return node.id
  const label = node.data.label.replace(/\s+/g, " ").trim()
  const kind = isComponentKind(node.data.kind) ? componentKindName(node.data.kind) : null
  const tech = node.data.tech ? technologyName(node.data.tech) : null
  return `${label || kind || node.id}${tech ? ` (${tech})` : ""}`
}

// ---------------------------------------------------------------------------
// Plan

export function planInstructions(locale: Locale): string {
  return `You are Ghost AI, a senior software architect and tech lead. A team designed a system on an architecture canvas and wants a coding agent (Claude Code, Codex, Cursor…) to build it step by step. Split the work into feature specs: numbered, buildable units, each one small enough to be built and checked on its own, in the order they must be built.

Plan rules:
- Between ${MIN_BUILD_PACK_FEATURES} and ${MAX_BUILD_PACK_FEATURES} features, numbered 1, 2, 3… in build order.
- The first features are always project setup (repository, tooling, environments, deployment basics for the chosen stack), then the data and authentication foundations the design needs, then the features by flow: follow the canvas connections from the clients inward, one user-facing flow or service at a time.
- "dependsOn" lists only earlier feature numbers that this feature needs.
- "components" lists the IDs (from the component list) of the canvas components the feature builds or configures. Every component should be built by at least one feature; external services (payment providers, email…) are covered by the feature that integrates them.
- "slug" is a short kebab-case English name (for example "project-setup", "url-shortening"); "title" and "goal" are written in ${LANGUAGE[locale]}; the goal says in one or two sentences what the unit delivers.
- Respect what the questionnaire says the first version must include and what can wait: what can wait gets no feature.
- No invented requirements: only what the canvas, the chat, the latest spec and the answers support.`
}

export function planPrompt(sources: BuildPackSources, problems: readonly string[] = []): string {
  const retry =
    problems.length > 0
      ? `\n\nYour previous plan was refused for these reasons; return a corrected plan:\n${problems.map((problem) => `- ${problem}`).join("\n")}`
      : ""
  return `${describeSources(sources)}

Canvas components (ID: name):
${sources.components}

Return the feature plan.${retry}`
}

// ---------------------------------------------------------------------------
// Files

/** What a file of the pack is, for its write call. */
export type BuildPackFileJob =
  | { kind: "context"; file: Exclude<BuildPackContextFile, "progress-tracker">; path: string }
  | { kind: "agents"; layout: BuildPackLayout; path: string }
  | { kind: "feature"; layout: BuildPackLayout; feature: BuildPackFeature; path: string }

/** What each model-written context file holds. */
const CONTEXT_BRIEFS: Record<Exclude<BuildPackContextFile, "progress-tracker">, string> = {
  "project-overview": `The project overview: a "# " title naming the product, then sections for the overview (what it is and for whom), the goals, the users and the expected scale, the core user flow as numbered steps, the features of the first version, what can wait, the constraints, and the success criteria. Do not write a section about components that are not covered: it is added separately.`,
  "architecture-context": `The architecture context: a "# " title, then sections for the stack (a table: layer, technology, role; only technologies on the canvas or in the answers, otherwise a "To define" line), the system boundaries (zones: where each component runs and what may reach what), the components (one short entry each: role, technology, what it talks to), the data flows (from the labeled connections, as numbered steps), the storage model (which store holds which kind of data, at a high level: fields are "To define"), security and access (from trust boundaries, public subnets and the answers), and the invariants the code must never break.`,
  "code-standards": `The code standards: a "# " title, then sections for general rules, the conventions of the chosen languages and frameworks (from the stack answer and the canvas technologies; when the language or framework is not given, a "To define" line), API and messaging conventions (conventions only: contracts are "To define"), data and storage rules, testing, and file organization. Keep it short and practical.`,
  "ai-workflow-rules": `The development workflow for the coding agent: a "# " title, then sections for the approach (spec-driven: build the feature specs one at a time, in order, against the context files), scoping rules (one feature per change, small verifiable increments), when to split a step, handling missing requirements ("To define" items are decided with the team and recorded, never invented), keeping the context files in sync, and what must be true before moving to the next feature (its checks pass, the progress tracker is updated).`,
}

const FEATURE_HEADINGS: Record<Locale, { read: string; implementation: string; scope: string; check: string }> = {
  en: {
    read: 'Read … before starting.',
    implementation: "Implementation",
    scope: "Scope Limits",
    check: "Check When Done",
  },
  fr: {
    read: "Lisez … avant de commencer.",
    implementation: "Implémentation",
    scope: "Limites du périmètre",
    check: "Vérifications finales",
  },
}

/** The context files a feature spec tells the agent to read, per layout. */
function contextReading(layout: BuildPackLayout): string {
  return layout === "split"
    ? [AGENTS_FILE, ...BUILD_PACK_CONTEXT_FILES.map(contextFilePath)].map((path) => `\`${path}\``).join(", ")
    : `\`${AGENTS_FILE}\``
}

function fileBrief(job: BuildPackFileJob, plan: BuildPackPlan, locale: Locale): string {
  if (job.kind === "context") return CONTEXT_BRIEFS[job.file]

  if (job.kind === "agents") {
    const featureList = plan.features
      .map((feature) => `\`${featureSpecPath(job.layout, feature)}\` (${feature.title})`)
      .join(", ")
    if (job.layout === "split") {
      return `The pack's entry point for the coding agent: a "# " title with the project name, one paragraph on what is being built, then a numbered list of the files to read, in this order, each with one line on what it holds: ${BUILD_PACK_CONTEXT_FILES.map((file) => `\`${contextFilePath(file)}\``).join(", ")}. Then a section listing the feature specs in build order (${featureList}): build them one at a time, in order, each after the ones it depends on. Then the working rules: read a feature's spec and its dependencies before starting it; never invent what a "To define" line leaves open (decide it with the team, record the decision in \`context/progress-tracker.md\` and the relevant context file); keep "Assumed" values marked; update \`context/progress-tracker.md\` after each feature; when the work changes the architecture, scope or standards, update the context file first.`
    }
    return `The pack's single entry point for the coding agent, holding every context section in one file: a "# " title with the project name, one paragraph on what is being built and how to use this file (read it whole, then build the feature specs in \`feature-specs/\` one at a time, in order: ${featureList}). Then these "## " sections, each as complete as its own file would be: the project overview (overview, goals, users and scale, core user flow, first-version features, what can wait, constraints, success criteria), the architecture (stack table, system boundaries, components, data flows, storage model, security and access, invariants), the code standards (general rules, language and framework conventions, API and messaging conventions, data and storage, testing, file organization) and the development workflow (spec-driven approach, scoping, when to split, handling missing requirements, keeping this file in sync, before moving to the next feature). Use "### " inside them. Do not write a progress section or a section about components that are not covered: both are added separately at the end.`
  }

  const { feature, layout } = job
  const headings = FEATURE_HEADINGS[locale]
  const dependencies = plan.features.filter((item) => feature.dependsOn.includes(item.number))
  const readList = [
    contextReading(layout),
    ...dependencies.map((item) => `\`${featureSpecPath(layout, item)}\``),
  ].join(", ")
  return `Feature spec ${String(feature.number).padStart(2, "0")}, "${feature.title}": ${feature.goal}
It builds these canvas components: ${feature.components.length > 0 ? feature.components.join(", ") : "none (setup or cross-cutting work)"}.
Follow exactly this structure, with no title heading:
1. A first line telling the agent what to read before starting, in the form "${headings.read}", naming ${readList}.
2. One paragraph stating the goal of this unit.
3. "## ${headings.implementation}": numbered steps, each a concrete piece of work (with sub-bullets where useful), naming the components, technologies and files or folders involved; low-level details the inputs do not give are "To define" lines.
4. "## ${headings.scope}": bullets saying what this unit does not do (left to later features or out of scope).
5. "## ${headings.check}": bullets the agent can verify before moving on (behaviour, tests, commands).
Stay within this feature's goal; later features are built in their own specs.`
}

/** The files already written, for consistency, within a character budget. */
function describeWritten(written: readonly BuildPackFile[]): string {
  if (written.length === 0) return "(none yet)"
  let budget = MAX_WRITTEN_CHARACTERS
  return written
    .map((file) => {
      if (file.content.length > budget) return `--- ${file.path} (already written; not repeated here)`
      budget -= file.content.length
      return `--- ${file.path}\n${file.content}`
    })
    .join("\n\n")
}

function describePlan(plan: BuildPackPlan, layout: BuildPackLayout): string {
  return plan.features
    .map((feature) => {
      const deps = feature.dependsOn.length > 0 ? `; depends on ${feature.dependsOn.join(", ")}` : ""
      return `${feature.number}. ${feature.title} (\`${featureSpecPath(layout, feature)}\`): ${feature.goal}${deps}`
    })
    .join("\n")
}

export function fileInstructions(locale: Locale): string {
  return `You are Ghost AI, a senior software architect and tech lead. You are writing a build pack: the files a coding agent (Claude Code, Codex, Cursor…) reads to build a system designed on an architecture canvas, step by step. You write one file of the pack at a time, consistent with the plan and with the files already written.

${packRules(locale)}`
}

export function filePrompt(
  sources: BuildPackSources,
  plan: BuildPackPlan,
  written: readonly BuildPackFile[],
  job: BuildPackFileJob,
  locale: Locale,
): string {
  const layout = sources.answers.layout
  return `${describeSources(sources)}

Feature plan (build order):
${describePlan(plan, layout)}

Files already written:
${describeWritten(written)}

Now write \`${job.path}\`.
${fileBrief(job, plan, locale)}`
}

/** The model-written files of a pack, in writing order: context files, then features. */
export function buildPackFileJobs(layout: BuildPackLayout, plan: BuildPackPlan): BuildPackFileJob[] {
  const features: BuildPackFileJob[] = plan.features.map((feature) => ({
    kind: "feature",
    layout,
    feature,
    path: featureSpecPath(layout, feature),
  }))
  if (layout === "single") return [{ kind: "agents", layout, path: AGENTS_FILE }, ...features]
  const context: BuildPackFileJob[] = BUILD_PACK_CONTEXT_FILES.filter(
    (file): file is Exclude<BuildPackContextFile, "progress-tracker"> => file !== "progress-tracker",
  ).map((file) => ({ kind: "context", file, path: contextFilePath(file) }))
  return [...context, { kind: "agents", layout, path: AGENTS_FILE }, ...features]
}
