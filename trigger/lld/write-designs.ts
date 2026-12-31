import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai"
import type { z } from "zod"

import type { Locale } from "@/lib/i18n/config"
import { componentNameOf, designBasisHash, designBasisOf } from "@/lib/lld/basis"
import { lldCanvasOf, type LldCanvas, type LldComponent } from "@/lib/lld/canvas"
import { limitFlowsForOne, matchFlows } from "@/lib/lld/flows"
import {
  checkContracts,
  contractsDraftSchema,
  contractsOfDesigns,
  knownInterfaces,
  resolveReferences,
  type ContractsDraft,
  type DesignContracts,
} from "@/lib/lld/references"
import { runNeedsContracts } from "@/lib/lld/selection"
import {
  DESIGN_ORDER,
  LLD_DOCUMENT_VERSION,
  designDraftSchema,
  designLimitProblems,
  flowsDraftSchema,
  type ComponentDesignDoc,
  type DesignBasis,
  type DesignDraft,
  type DesignFlow,
  type DesignFlowSet,
  type DesignInconsistency,
  type DesignType,
  type FlowsDraft,
} from "@/lib/lld/schema"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

import {
  componentInstructions,
  componentPrompt,
  contractsInstructions,
  contractsPrompt,
  flowsInstructions,
  flowsPrompt,
  neighbourDesigns,
  type LldSources,
} from "./instructions"

// The low-level design core (spec 53), shared by the task and
// `npm run lld:check` (which runs it on a mock model): contracts (when the
// run designs several components or the project has none yet), one call per
// component in reference order, each checked with code and saved as soon as
// it passes, then the flows. Provider errors stop the run; what was saved
// stays.

export type LldProgress =
  | { phase: "contracts" }
  /** `done` components designed of `total`; `name` is the one being designed. */
  | { phase: "writing"; done: number; total: number; name: string }
  | { phase: "flows" }

/** What saving a design needs: the document and what it was made from. */
export interface DesignToSave {
  doc: ComponentDesignDoc
  basis: DesignBasis
  basisHash: string
}

export interface WriteDesignsOptions {
  model: LanguageModel
  locale: Locale
  signal?: AbortSignal
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  /** The components to design (others are ignored). */
  nodeIds: readonly string[]
  instruction?: string
  sources: LldSources
  /** The latest design of each component that has one. */
  existing: readonly ComponentDesignDoc[]
  existingFlows: DesignFlowSet | null
  /** Saves one design; called as soon as it passes. */
  saveDesign: (design: DesignToSave) => Promise<void>
  /**
   * Saves the run's flows, merged into the latest set by the caller
   * (`removedKeys`: flows the run dropped from those it read). Returns the
   * number of flows saved.
   */
  saveFlows: (flows: DesignFlow[], removedKeys: Set<string>) => Promise<number>
  onProgress?: (progress: LldProgress) => void | Promise<void>
}

export interface WrittenDesigns {
  /** Components designed and saved, in writing order. */
  designed: string[]
  /** Components whose design failed twice (the run went on). */
  failed: string[]
  /** Whether the run settled contracts first. */
  usedContracts: boolean
  /** Flows saved; null when the flows call failed twice. */
  flowCount: number | null
  /** Inconsistencies found in the saved designs and flows. */
  inconsistencies: number
}

/** No component could be designed. */
export class LldNothingDesignedError extends Error {
  constructor(readonly failed: readonly string[]) {
    super(`No component could be designed (${failed.length} failed)`)
    this.name = "LldNothingDesignedError"
  }
}

/** The components to design, in reference order (data, messaging, integrations, services, edge, clients), canvas order within a type. */
export function generationOrder(canvas: LldCanvas, nodeIds: readonly string[]): LldComponent[] {
  const wanted = new Set(nodeIds)
  const components = [...canvas.components.values()].filter(
    (component) => wanted.has(component.id) && component.designType !== null,
  )
  return DESIGN_ORDER.flatMap((type) => components.filter((component) => component.designType === type))
}

async function structured<T>(
  options: WriteDesignsOptions,
  call: { instructions: string; prompt: string; schema: z.ZodType },
): Promise<T | null> {
  try {
    const { output } = await generateText({
      model: options.model,
      instructions: call.instructions,
      prompt: call.prompt,
      output: Output.object({ schema: call.schema }),
      abortSignal: options.signal,
    })
    return output as T
  } catch (error) {
    // An answer that does not match the schema counts as refused; anything else (provider errors) stops the run.
    if (NoObjectGeneratedError.isInstance(error)) return null
    throw error
  }
}

async function settleContracts(
  options: WriteDesignsOptions,
  canvas: LldCanvas,
  toDesign: readonly string[],
): Promise<DesignContracts> {
  const existing = contractsOfDesigns(options.existing)
  let problems: string[] = []
  let best: DesignContracts | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    const draft = await structured<ContractsDraft>(options, {
      instructions: contractsInstructions(options.locale),
      prompt: contractsPrompt(options.sources, canvas, toDesign, existing, problems),
      schema: contractsDraftSchema,
    })
    if (!draft) {
      problems = ["The answer did not match the contracts schema."]
      continue
    }
    const check = checkContracts(draft, canvas, options.existing)
    best = check.contracts
    if (check.problems.length === 0) return check.contracts
    problems = check.problems
  }
  // Contracts help consistency but are not a design: keep what passed.
  return best ?? existing
}

interface ComponentResult {
  draft: DesignDraft
  inconsistencies: DesignInconsistency[]
}

async function designComponent(
  options: WriteDesignsOptions,
  canvas: LldCanvas,
  component: LldComponent,
  contracts: DesignContracts | null,
  designs: ReadonlyMap<string, ComponentDesignDoc>,
): Promise<ComponentResult | null> {
  const type = component.designType as DesignType
  const node = options.nodes.find((item) => item.id === component.id)
  const description =
    node && node.type === "canvasNode" && "description" in node.data ? (node.data.description ?? "") : ""
  let problems: string[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    const draft = await structured<DesignDraft>(options, {
      instructions: componentInstructions(options.locale),
      prompt: componentPrompt({
        sources: options.sources,
        canvas,
        edges: options.edges,
        component,
        description,
        contracts,
        neighbours: neighbourDesigns(canvas, component.id, designs),
        previous: options.existing.find((design) => design.nodeId === component.id) ?? null,
        instruction: options.instruction,
        problems,
      }),
      schema: designDraftSchema(type),
    })
    if (!draft) {
      problems = ["The answer did not match the design schema."]
      continue
    }
    problems = designLimitProblems(type, draft)
    if (problems.length > 0) continue
    const interfaces = knownInterfaces([...designs.values()], contracts ?? contractsOfDesigns([...designs.values()]))
    const inconsistencies = resolveReferences(type, draft, { canvas, interfaces, nodeId: component.id })
    return { draft, inconsistencies }
  }
  return null
}

/**
 * Writes the designs of `nodeIds` and the flows. Each design is saved as soon
 * as it passes (schema, limits; references are checked and unresolved ones
 * kept as inconsistencies); a component that fails twice is skipped. The
 * flows call sees every design; for a run of one component only the flows it
 * takes part in change (at most 3 new).
 */
export async function writeDesigns(options: WriteDesignsOptions): Promise<WrittenDesigns> {
  const canvas = lldCanvasOf(options.nodes, options.edges)
  const order = generationOrder(canvas, options.nodeIds)
  const designs = new Map(options.existing.map((design) => [design.nodeId, design]))
  const usedContracts = runNeedsContracts(order.length, options.existing.length > 0)

  let contracts: DesignContracts | null = null
  if (usedContracts) {
    await options.onProgress?.({ phase: "contracts" })
    contracts = await settleContracts(options, canvas, order.map((component) => component.id))
  }

  const designed: string[] = []
  const failed: string[] = []
  let inconsistencies = 0
  for (const [index, component] of order.entries()) {
    await options.onProgress?.({ phase: "writing", done: index, total: order.length, name: component.name })
    const result = await designComponent(options, canvas, component, contracts, designs)
    if (!result) {
      failed.push(component.id)
      continue
    }
    const basis = designBasisOf(options.nodes, options.edges, component.id)
    if (!basis) {
      failed.push(component.id)
      continue
    }
    const node = options.nodes.find((item) => item.id === component.id)
    const doc = {
      version: LLD_DOCUMENT_VERSION,
      nodeId: component.id,
      designType: component.designType,
      name: node && node.type === "canvasNode" ? componentNameOf(node) : component.name,
      kind: component.kind ?? "",
      tech: component.tech,
      summary: result.draft.summary,
      assumptions: result.draft.assumptions,
      openQuestions: result.draft.openQuestions,
      content: result.draft.content,
      inconsistencies: result.inconsistencies,
    } as ComponentDesignDoc
    await options.saveDesign({ doc, basis, basisHash: designBasisHash(basis) })
    designs.set(component.id, doc)
    designed.push(component.id)
    inconsistencies += result.inconsistencies.length
  }
  if (designed.length === 0) throw new LldNothingDesignedError(failed)
  await options.onProgress?.({ phase: "writing", done: order.length, total: order.length, name: "" })

  // Flows: one call with every design.
  await options.onProgress?.({ phase: "flows" })
  const onlyFor = order.length === 1 ? order[0] : null
  const existingKeys = new Set((options.existingFlows?.flows ?? []).map((flow) => flow.key))
  let flowCount: number | null = null
  let problems: string[] = []
  for (let attempt = 0; attempt < 2 && flowCount === null; attempt++) {
    const draft = await structured<FlowsDraft>(options, {
      instructions: flowsInstructions(options.locale),
      prompt: flowsPrompt({
        sources: options.sources,
        canvas,
        designs: [...designs.values()].filter((design) => canvas.components.has(design.nodeId)),
        existing: options.existingFlows,
        onlyFor,
        problems,
      }),
      schema: flowsDraftSchema,
    })
    if (!draft) {
      problems = ["The answer did not match the flows schema."]
      continue
    }
    const matched = matchFlows(draft.flows, canvas, existingKeys)
    let flows = matched.flows
    let removed = new Set<string>()
    if (onlyFor) {
      flows = limitFlowsForOne(flows, onlyFor.id, existingKeys)
    } else {
      const returned = new Set(flows.map((flow) => flow.key))
      removed = new Set([...existingKeys].filter((key) => !returned.has(key)))
    }
    if (flows.length === 0 && draft.flows.length > 0) {
      problems = ["No flow had a step between two components of the canvas; use the component IDs from the list."]
      continue
    }
    flowCount = await options.saveFlows(flows, removed)
    inconsistencies += flows.reduce((sum, flow) => sum + flow.steps.filter((step) => step.edgeId === null).length, 0)
  }

  return { designed, failed, usedContracts, flowCount, inconsistencies }
}
