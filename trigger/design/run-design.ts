import { generateText, isStepCount, type LanguageModel } from "ai"

import type { Locale } from "@/lib/i18n/config"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

import type { AgentPresence } from "./agent-presence"
import {
  applyDesignReview,
  createCanvasTools,
  createRunChanges,
  createTally,
  describeCanvas,
  type DesignReviewOutcome,
  type DesignTally,
  type FlowWriter,
} from "./canvas-tools"
import { designInstructions, designPrompt } from "./instructions"

/**
 * Most model calls per run. Each step is one call that may make several tool
 * calls. Spec 41's larger tool set (components, then edges, zones and notes,
 * plus corrections after a refusal) needs more rounds than the first agent's
 * 8; measured with `scripts/eval-design-agent.ts` (see `progress-tracker.md`).
 * The task's 300s max duration still bounds the run.
 */
export const MAX_DESIGN_STEPS = 14

export interface DesignRunOptions {
  prompt: string
  roomId: string
  locale: Locale
  /** The canvas as the run starts (from `readCanvas`). */
  canvas: { nodes: CanvasNode[]; edges: CanvasEdge[] }
  presence: Pick<AgentPresence, "moveTo">
  signal?: AbortSignal
  /**
   * Called after each model step with the counts so far, and the step's
   * tool calls with what each tool answered (for logs and the eval).
   */
  onStepEnd?: (tally: DesignTally, calls: StepToolCall[]) => Promise<void> | void
  /** Where the tools write; the room's Liveblocks storage by default. */
  write?: FlowWriter
  /**
   * The model to run: the starter's own connection in the task
   * (`loadRunModel`), an environment key in the eval (spec 45).
   */
  model: LanguageModel
}

/** One tool call of a step and the tool's answer. */
export interface StepToolCall {
  tool: string
  input: unknown
  /** The tool's answer, or the input error sent back to the model. */
  output: unknown
}

export interface DesignRunResult {
  tally: DesignTally
  /** The model's own summary, in the run's language. */
  summary: string
  /** Model calls made. */
  steps: number
  review: DesignReviewOutcome
}

/**
 * One design run: the model edits the canvas through the tools, then the
 * final review (checked with code) fixes overlaps and zone bounds and counts
 * what is left.
 */
export async function runDesign({
  prompt,
  roomId,
  locale,
  canvas,
  presence,
  signal,
  onStepEnd,
  write,
  model,
}: DesignRunOptions): Promise<DesignRunResult> {
  const tally = createTally()
  const changes = createRunChanges()
  const result = await generateText({
    model,
    instructions: designInstructions(locale),
    prompt: designPrompt(prompt, describeCanvas(canvas.nodes, canvas.edges)),
    tools: createCanvasTools({ roomId, presence, tally, changes, write }),
    // One tool call at a time: each edit sees the previous one's result,
    // so layout never places two new nodes in the same free cell.
    toolCallConcurrency: 1,
    stopWhen: isStepCount(MAX_DESIGN_STEPS),
    abortSignal: signal,
    onStepEnd: async (step) => {
      const calls = step.content.flatMap((part): StepToolCall[] =>
        part.type === "tool-result" || part.type === "tool-error"
          ? [
              {
                tool: part.toolName,
                input: part.input,
                output: part.type === "tool-result" ? part.output : String(part.error),
              },
            ]
          : [],
      )
      await onStepEnd?.(tally, calls)
    },
  })
  const review = await applyDesignReview(roomId, changes, write)
  return {
    tally,
    summary: result.text.trim(),
    steps: result.steps.length,
    review,
  }
}
