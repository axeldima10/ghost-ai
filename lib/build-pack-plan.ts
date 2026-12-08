import { z } from "zod"

import type { BuildPackLayout } from "@/lib/build-pack-input"
import type { Locale } from "@/lib/i18n/config"

// The build pack's plan and file layout (spec 46): pure functions shared by
// the task, the preview and `npm run pack:check`. No `server-only`.

/** Fewest and most features a plan may hold. */
export const MIN_BUILD_PACK_FEATURES = 4
export const MAX_BUILD_PACK_FEATURES = 20

/** Longest feature slug kept in a file name. */
const MAX_FEATURE_SLUG_LENGTH = 48

/**
 * What the plan call returns (AI SDK structured output). Bounds are checked
 * with code (`checkBuildPackPlan`), not in the schema, since some providers
 * refuse schema constraints.
 */
export const buildPackPlanSchema = z.object({
  features: z.array(
    z.object({
      number: z.number().int().describe("1 for the first feature, then 2, 3… in build order"),
      slug: z.string().describe("short kebab-case English name, used in the file name"),
      title: z.string().describe("the feature's title, in the pack's language"),
      goal: z.string().describe("one or two sentences: what this unit delivers"),
      dependsOn: z
        .array(z.number().int())
        .describe("numbers of the earlier features this one needs"),
      components: z
        .array(z.string())
        .describe("IDs of the canvas components this feature builds"),
    }),
  ),
})

export type BuildPackPlanDraft = z.output<typeof buildPackPlanSchema>

/** One buildable unit of the pack, checked. */
export interface BuildPackFeature {
  number: number
  slug: string
  title: string
  goal: string
  dependsOn: number[]
  components: string[]
}

export interface BuildPackPlan {
  features: BuildPackFeature[]
}

export type PlanCheck =
  | {
      ok: true
      plan: BuildPackPlan
      /** Canvas component IDs no feature builds (listed as "Not covered yet"). */
      uncovered: string[]
    }
  | { ok: false; problems: string[] }

/** `my feature` → `my-feature`: ASCII letters and digits, single hyphens. */
export function toFeatureSlug(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_FEATURE_SLUG_LENGTH)
    .replace(/-+$/g, "")
}

/**
 * Checks a plan with code: 4–20 features numbered 1, 2, 3… in order (a plan
 * listed out of order is sorted first), every dependency an earlier
 * feature, a usable and unique slug, a title and a goal. Component IDs not on
 * the canvas are dropped; canvas components no feature builds are returned
 * as `uncovered`. Problems are English, for the model's second attempt.
 */
export function checkBuildPackPlan(
  draft: BuildPackPlanDraft,
  componentIds: readonly string[],
): PlanCheck {
  const problems: string[] = []
  const count = draft.features.length
  if (count < MIN_BUILD_PACK_FEATURES || count > MAX_BUILD_PACK_FEATURES) {
    problems.push(
      `The plan has ${count} features; it needs between ${MIN_BUILD_PACK_FEATURES} and ${MAX_BUILD_PACK_FEATURES}.`,
    )
  }

  const sorted = [...draft.features].sort((a, b) => a.number - b.number)
  sorted.forEach((feature, index) => {
    if (feature.number !== index + 1) {
      problems.push(
        `Feature numbers must be 1, 2, 3… without gaps or repeats; found ${feature.number} where ${index + 1} was expected.`,
      )
    }
  })

  const known = new Set(componentIds)
  const slugs = new Set<string>()
  const features: BuildPackFeature[] = sorted.map((feature) => {
    const slug = toFeatureSlug(feature.slug) || toFeatureSlug(feature.title)
    if (!slug) problems.push(`Feature ${feature.number} has no usable slug.`)
    else if (slugs.has(slug)) problems.push(`Two features share the slug "${slug}".`)
    slugs.add(slug)
    if (!feature.title.trim()) problems.push(`Feature ${feature.number} has no title.`)
    if (!feature.goal.trim()) problems.push(`Feature ${feature.number} has no goal.`)
    for (const dependency of feature.dependsOn) {
      if (!Number.isInteger(dependency) || dependency < 1 || dependency >= feature.number) {
        problems.push(
          `Feature ${feature.number} depends on ${dependency}, which is not an earlier feature.`,
        )
      }
    }
    return {
      number: feature.number,
      slug,
      title: oneLine(feature.title),
      goal: oneLine(feature.goal),
      dependsOn: [...new Set(feature.dependsOn)].sort((a, b) => a - b),
      components: [...new Set(feature.components.filter((id) => known.has(id)))],
    }
  })

  if (problems.length > 0) return { ok: false, problems: [...new Set(problems)] }
  const covered = new Set(features.flatMap((feature) => feature.components))
  return {
    ok: true,
    plan: { features },
    uncovered: componentIds.filter((id) => !covered.has(id)),
  }
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

// ---------------------------------------------------------------------------
// Layout

/** Context files of the split layout, in reading order (without `context/`). */
export const BUILD_PACK_CONTEXT_FILES = [
  "project-overview",
  "architecture-context",
  "code-standards",
  "ai-workflow-rules",
  "progress-tracker",
] as const

export type BuildPackContextFile = (typeof BUILD_PACK_CONTEXT_FILES)[number]

export const AGENTS_FILE = "AGENTS.md"

/** `01-project-setup.md`. */
export function featureFileName(feature: Pick<BuildPackFeature, "number" | "slug">): string {
  return `${String(feature.number).padStart(2, "0")}-${feature.slug}.md`
}

/** Where a pack's feature specs live. */
export function featureSpecDir(layout: BuildPackLayout): string {
  return layout === "split" ? "context/feature-specs" : "feature-specs"
}

export function featureSpecPath(layout: BuildPackLayout, feature: BuildPackFeature): string {
  return `${featureSpecDir(layout)}/${featureFileName(feature)}`
}

export function contextFilePath(file: BuildPackContextFile): string {
  return `context/${file}.md`
}

/**
 * Every file of a pack, in reading order. Split: `AGENTS.md`, the five
 * context files, then `context/feature-specs/*`. Single: `AGENTS.md`
 * (holding every context section) and `feature-specs/*`.
 */
export function buildPackFilePaths(layout: BuildPackLayout, plan: BuildPackPlan): string[] {
  const features = plan.features.map((feature) => featureSpecPath(layout, feature))
  return layout === "split"
    ? [AGENTS_FILE, ...BUILD_PACK_CONTEXT_FILES.map(contextFilePath), ...features]
    : [AGENTS_FILE, ...features]
}

// ---------------------------------------------------------------------------
// Markers and code-written sections

/**
 * How the pack marks what is undecided and what is assumed, per language.
 * The preview highlights "To define" lines in either language.
 */
export const BUILD_PACK_MARKERS: Record<Locale, { toDefine: string; assumed: string }> = {
  en: { toDefine: "To define:", assumed: "Assumed:" },
  fr: { toDefine: "À définir :", assumed: "Hypothèse :" },
}

/** A line's text stripped of Markdown list, quote, heading and emphasis marks. */
function plainLine(line: string): string {
  return line
    .trim()
    .replace(/^(?:>\s*)+/, "")
    .replace(/^(?:[-*+]\s+|\d+[.)]\s+)/, "")
    .replace(/^(?:-\s*)?\[[ xX]\]\s+/, "")
    .replace(/^#{1,6}\s+/, "")
    .replace(/[*_`]/g, "")
    .trim()
}

const TO_DEFINE_LINE = /^(?:to define|à définir|a définir)\s*:\s*(.*)$/i

/** The decision a "To define" line asks for, or null when the line is not one. */
export function toDefineItemOf(line: string): string | null {
  const match = TO_DEFINE_LINE.exec(plainLine(line).normalize("NFC"))
  return match ? match[1].trim() || null : null
}

/** Whether a rendered line or paragraph is a "To define" line (for highlighting). */
export function isToDefineText(text: string): boolean {
  return TO_DEFINE_LINE.test(plainLine(text).normalize("NFC"))
}

export interface ToDefineItem {
  /** The file it was written in. */
  path: string
  text: string
}

/** Every "To define" item of the given files, once each, in file order. */
export function collectToDefine(files: readonly { path: string; content: string }[]): ToDefineItem[] {
  const seen = new Set<string>()
  const items: ToDefineItem[] = []
  for (const file of files) {
    for (const line of file.content.split("\n")) {
      const text = toDefineItemOf(line)
      if (!text) continue
      const key = text.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      items.push({ path: file.path, text })
    }
  }
  return items
}

const TRACKER_TEXT: Record<
  Locale,
  {
    title: string
    intro: string
    phase: string
    phaseValue: string
    features: string
    notStarted: string
    dependsOn: string
    openQuestions: string
    noOpenQuestions: string
    from: string
    notCovered: string
    notCoveredIntro: string
  }
> = {
  en: {
    title: "Progress Tracker",
    intro:
      "Update this file after each feature: what was done, what was checked, and the decisions taken for the open questions.",
    phase: "Current Phase",
    phaseValue: "Not started: begin with feature 01.",
    features: "Features",
    notStarted: "not started",
    dependsOn: "depends on",
    openQuestions: "Open Questions",
    noOpenQuestions: "None yet.",
    from: "from",
    notCovered: "Not covered yet",
    notCoveredIntro: "These canvas components are not built by any feature of this pack yet:",
  },
  fr: {
    title: "Suivi d'avancement",
    intro:
      "Mettez ce fichier à jour après chaque fonctionnalité : ce qui a été fait, ce qui a été vérifié et les décisions prises sur les questions ouvertes.",
    phase: "Phase actuelle",
    phaseValue: "Pas commencé : commencez par la fonctionnalité 01.",
    features: "Fonctionnalités",
    notStarted: "pas commencée",
    dependsOn: "dépend de",
    openQuestions: "Questions ouvertes",
    noOpenQuestions: "Aucune pour l'instant.",
    from: "dans",
    notCovered: "Pas encore couvert",
    notCoveredIntro:
      "Ces composants du canvas ne sont encore construits par aucune fonctionnalité de ce pack :",
  },
}

/**
 * The progress tracker, written with code so that it lists every feature
 * (not started) and every "To define" item as an open question. `level` is
 * the heading level of its title: 1 for `progress-tracker.md`, 2 inside the
 * single layout's `AGENTS.md`.
 */
export function buildProgressTracker(
  locale: Locale,
  layout: BuildPackLayout,
  plan: BuildPackPlan,
  toDefine: readonly ToDefineItem[],
  level: 1 | 2 = 1,
): string {
  const text = TRACKER_TEXT[locale]
  const h = (depth: number) => "#".repeat(level + depth)
  const features = plan.features.map((feature) => {
    const number = String(feature.number).padStart(2, "0")
    const deps =
      feature.dependsOn.length > 0
        ? ` (${text.dependsOn} ${feature.dependsOn.map((n) => String(n).padStart(2, "0")).join(", ")})`
        : ""
    return `- [ ] ${number} ${feature.title}: \`${featureSpecPath(layout, feature)}\`, ${text.notStarted}${deps}`
  })
  const questions =
    toDefine.length > 0
      ? toDefine.map(
          (item) => `- ${BUILD_PACK_MARKERS[locale].toDefine} ${item.text} (${text.from} \`${item.path}\`)`,
        )
      : [`- ${text.noOpenQuestions}`]
  return [
    `${h(0)} ${text.title}`,
    "",
    text.intro,
    "",
    `${h(1)} ${text.phase}`,
    "",
    `- ${text.phaseValue}`,
    "",
    `${h(1)} ${text.features}`,
    "",
    ...features,
    "",
    `${h(1)} ${text.openQuestions}`,
    "",
    ...questions,
    "",
  ].join("\n")
}

/**
 * The overview's "Not covered yet" section (canvas components no feature
 * builds), or "" when every component is covered. Written with code, so
 * nothing uncovered can be left out.
 */
export function notCoveredSection(locale: Locale, names: readonly string[]): string {
  if (names.length === 0) return ""
  const text = TRACKER_TEXT[locale]
  return [`## ${text.notCovered}`, "", text.notCoveredIntro, "", ...names.map((name) => `- ${name}`), ""].join(
    "\n",
  )
}
