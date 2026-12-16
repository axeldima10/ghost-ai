import { TEMPLATE_LESSONS } from "@/lib/lessons/templates"
import type { LearnBullet, LessonDef, LessonStepDef, LessonTag } from "@/lib/lessons/types"
import { templateOf } from "@/lib/starter-templates"

/**
 * Finding a lesson on a canvas (spec 47a). An imported template keeps its
 * element IDs as `{templateId}-{stamp}-{n}-{localId}` (spec 42
 * `instantiateTemplate`), so a lesson finds its elements by that prefix,
 * whatever was moved, renamed or added since.
 *
 * - A canvas holds a lesson's template when at least half of the template's
 *   components are there under one import prefix; several imports give one
 *   lesson each.
 * - Elements the user deleted are skipped; a step that loses every element
 *   it adds is skipped too, unless a connection still appears at it.
 * - Elements the user added appear in a last "Your additions" step before
 *   the recap when a connection links them to the lesson, or when they sit
 *   inside one of the lesson's zones. Everything else stays hidden.
 */

/** What matching needs from a node. */
export interface LessonNode {
  id: string
  type?: string
  parentId?: string
}

/** What matching needs from a connection. */
export interface LessonEdge {
  id: string
  source: string
  target: string
}

/** The ID of the "Your additions" step. */
export const ADDITIONS_STEP_ID = "additions"

/** A step as played on this canvas. */
export interface ResolvedLessonStep {
  /** The definition's ID, or `ADDITIONS_STEP_ID`. */
  id: string
  tag: LessonTag
  /** The definition (null for the additions step). */
  def: LessonStepDef | null
  /** Canvas node IDs that appear at this step. */
  nodes: string[]
  /** Canvas edge IDs that appear at this step. */
  edges: string[]
  /** Canvas edge IDs a packet travels along, in order. */
  path: string[]
}

export interface ResolvedLesson {
  /** The import prefix, unique on the canvas. */
  key: string
  def: LessonDef
  /** 1 for the first import of this template, 2 for the second… */
  ordinal: number
  /** How many imports of this template the canvas has a lesson for. */
  ofTemplate: number
  steps: ResolvedLessonStep[]
}

const IMPORT_SUFFIX = /^([0-9a-z]+)-(\d+)-(.+)$/

/** `{templateId}-{stamp}-{n}` and the local ID, when `id` is an imported template element. */
function splitImportedId(
  templateId: string,
  id: string,
): { prefix: string; localId: string } | null {
  if (!id.startsWith(`${templateId}-`)) return null
  const match = IMPORT_SUFFIX.exec(id.slice(templateId.length + 1))
  if (!match) return null
  return { prefix: `${templateId}-${match[1]}-${match[2]}`, localId: match[3] }
}

export interface ImportGroup {
  prefix: string
  /** Local ID → canvas node ID. */
  nodes: Map<string, string>
  /** Local connection ID → canvas edge ID. */
  edges: Map<string, string>
}

export function importGroups(
  def: Pick<LessonDef, "templateId">,
  nodes: readonly LessonNode[],
  edges: readonly LessonEdge[],
): ImportGroup[] {
  const groups = new Map<string, ImportGroup>()
  const groupOf = (prefix: string) => {
    let group = groups.get(prefix)
    if (!group) {
      group = { prefix, nodes: new Map(), edges: new Map() }
      groups.set(prefix, group)
    }
    return group
  }
  for (const node of nodes) {
    const split = splitImportedId(def.templateId, node.id)
    if (split) groupOf(split.prefix).nodes.set(split.localId, node.id)
  }
  for (const edge of edges) {
    const split = splitImportedId(def.templateId, edge.id)
    if (split && groups.has(split.prefix)) groupOf(split.prefix).edges.set(split.localId, edge.id)
  }
  return [...groups.values()]
}

/** Resolves one import of a lesson's template; null when too little of it is left. */
function resolveImport(
  def: LessonDef,
  group: ImportGroup,
  nodes: readonly LessonNode[],
  edges: readonly LessonEdge[],
  claimed: ReadonlySet<string>,
): Omit<ResolvedLesson, "ordinal" | "ofTemplate"> | null {
  const template = templateOf(def.templateId)
  if (!template) return null
  const components = template.nodes.filter((node) => node.type === "canvasNode")
  const present = components.filter((node) => group.nodes.has(node.id)).length
  if (present * 2 < components.length) return null

  const recapIndex = def.steps.findIndex((step) => step.tag === "recap")
  const steps: ResolvedLessonStep[] = def.steps.map((step) => ({
    id: step.id,
    tag: step.tag,
    def: step,
    nodes: step.adds.flatMap((local) => {
      const id = group.nodes.get(local)
      return id ? [id] : []
    }),
    edges: [],
    path: (step.path ?? []).flatMap((local) => {
      const id = group.edges.get(local)
      return id ? [id] : []
    }),
  }))

  // When each lesson node appears.
  const stepOfNode = new Map<string, number>()
  steps.forEach((step, index) => {
    for (const id of step.nodes) stepOfNode.set(id, index)
  })

  // The user's additions linked to the lesson.
  const lessonZones = new Set(
    template.nodes
      .filter((node) => node.type === "canvasZone")
      .flatMap((node) => {
        const id = group.nodes.get(node.id)
        return id ? [id] : []
      }),
  )
  const byId = new Map(nodes.map((node) => [node.id, node]))
  function insideLessonZone(node: LessonNode): boolean {
    const seen = new Set<string>()
    let parent = node.parentId
    while (parent && !seen.has(parent)) {
      if (lessonZones.has(parent)) return true
      seen.add(parent)
      parent = byId.get(parent)?.parentId
    }
    return false
  }
  const additions: string[] = []
  const isOther = (id: string) => !stepOfNode.has(id) && !claimed.has(id)
  for (const node of nodes) {
    if (!isOther(node.id)) continue
    const linked = edges.some(
      (edge) =>
        (edge.source === node.id && stepOfNode.has(edge.target)) ||
        (edge.target === node.id && stepOfNode.has(edge.source)),
    )
    if (linked || insideLessonZone(node)) additions.push(node.id)
  }

  const additionsIndex = additions.length > 0 ? recapIndex : -1
  const additionsStep: ResolvedLessonStep | null =
    additions.length > 0
      ? { id: ADDITIONS_STEP_ID, tag: "solution", def: null, nodes: additions, edges: [], path: [] }
      : null
  const all = additionsStep ? [...steps.slice(0, recapIndex), additionsStep, ...steps.slice(recapIndex)] : steps
  const appearAt = (id: string): number | undefined => {
    if (additions.includes(id)) return additionsIndex
    const index = stepOfNode.get(id)
    // Steps after the additions step moved one place.
    return index === undefined ? undefined : additionsStep && index >= recapIndex ? index + 1 : index
  }

  // Connections: at the step that names them, else once both ends are shown.
  const namedAt = new Map<string, number>()
  all.forEach((step, index) => {
    for (const local of step.def?.connections ?? []) {
      const id = group.edges.get(local)
      if (id) namedAt.set(id, index)
    }
  })
  for (const edge of edges) {
    const from = appearAt(edge.source)
    const to = appearAt(edge.target)
    if (from === undefined || to === undefined) continue
    const index = Math.max(namedAt.get(edge.id) ?? 0, from, to)
    all[index].edges.push(edge.id)
  }

  // Steps that lost everything they add (deleted by the user) are skipped.
  const kept = all.filter(
    (step) =>
      step.def === null ||
      step.def.adds.length === 0 ||
      step.nodes.length > 0 ||
      step.edges.length > 0,
  )
  return { key: group.prefix, def, steps: kept }
}

/**
 * The lessons of a canvas, in template gallery order then import order.
 * Pure: computed from a snapshot, never stored.
 */
export function findLessons(
  nodes: readonly LessonNode[],
  edges: readonly LessonEdge[],
  lessons: readonly LessonDef[] = TEMPLATE_LESSONS,
): ResolvedLesson[] {
  const groupsOf = lessons.map((def) =>
    importGroups(def, nodes, edges).sort((a, b) => a.prefix.localeCompare(b.prefix)),
  )
  const resolved: ResolvedLesson[] = []
  lessons.forEach((def, defIndex) => {
    const own: Omit<ResolvedLesson, "ordinal" | "ofTemplate">[] = []
    for (const group of groupsOf[defIndex]) {
      // Elements of other imports (of any template) are never someone's additions.
      const claimed = new Set(
        groupsOf.flat().filter((other) => other !== group).flatMap((other) => [...other.nodes.values()]),
      )
      const lesson = resolveImport(def, group, nodes, edges, claimed)
      if (lesson) own.push(lesson)
    }
    own.forEach((lesson, index) =>
      resolved.push({ ...lesson, ordinal: index + 1, ofTemplate: own.length }),
    )
  })
  return resolved
}

/** Whether the canvas has a lesson (cheaper reading for the Play button). */
export function hasLesson(nodes: readonly LessonNode[], edges: readonly LessonEdge[]): boolean {
  return findLessons(nodes, edges).length > 0
}

/** What the canvas shows at a step of a lesson. */
export interface LessonFrame {
  /** Nodes and edges shown (earlier steps and this one). */
  shown: Set<string>
  /** Nodes and edges that appear at this step. */
  fresh: Set<string>
}

export function lessonFrameAt(lesson: ResolvedLesson, stepIndex: number): LessonFrame {
  const shown = new Set<string>()
  const fresh = new Set<string>()
  lesson.steps.slice(0, stepIndex + 1).forEach((step, index) => {
    for (const id of [...step.nodes, ...step.edges]) {
      shown.add(id)
      if (index === stepIndex) fresh.add(id)
    }
  })
  return { shown, fresh }
}

/** The "What you'll learn" bullets covered up to a step (all of them at the recap). */
export function learnedAt(lesson: ResolvedLesson, stepIndex: number): Set<LearnBullet> {
  const steps = lesson.steps.slice(0, stepIndex + 1)
  if (steps.at(-1)?.tag === "recap") return new Set<LearnBullet>([1, 2, 3])
  return new Set(steps.flatMap((step) => step.def?.learns ?? []))
}

/**
 * A metric's value at a step: the last value set up to it (null before
 * the first one), and whether this step changed it.
 */
export function metricAt(
  lesson: ResolvedLesson,
  stepIndex: number,
  metric: string,
): { stepId: string | null; previousStepId: string | null; changed: boolean } {
  let stepId: string | null = null
  let previousStepId: string | null = null
  lesson.steps.slice(0, stepIndex + 1).forEach((step) => {
    if (step.def?.metrics?.includes(metric)) {
      previousStepId = stepId
      stepId = step.id
    }
  })
  const changed = lesson.steps[stepIndex]?.def?.metrics?.includes(metric) ?? false
  return { stepId, previousStepId: changed ? previousStepId : null, changed }
}
