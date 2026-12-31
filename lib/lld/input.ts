import { z } from "zod"

import { aiEffortSchema, aiModelIdSchema } from "@/lib/ai-providers"
import { localeSchema } from "@/lib/i18n/locale-schema"
import { LLD_LIMITS } from "@/lib/lld/schema"
import { type ParseResult, readJsonObject } from "@/lib/project-input"

// Input of low-level design runs (spec 53), shared by `POST /api/ai/lld`
// (request body), the `generate-lld` task (payload) and the client. No
// `server-only`.

/** Which components a run designs: those without a design, those also out of date, or all. */
export const LLD_RUN_MODES = ["missing", "outdated", "all"] as const

export type LldRunMode = (typeof LLD_RUN_MODES)[number]

const idSchema = z.string().trim().min(1).max(200)

const instructionSchema = z
  .string()
  .trim()
  .max(LLD_LIMITS.instruction)
  .optional()
  // An empty instruction is no instruction.
  .transform((value) => (value ? value : undefined))

/**
 * Body of `POST /api/ai/lld`. `nodeIds` limits the run to a selection; the
 * project comes from `roomId`, never the client; the task reads the canvas,
 * the chat, the latest spec and pack and the existing designs itself.
 */
export const lldRequestSchema = z.object({
  roomId: idSchema,
  nodeIds: z.array(idSchema).min(1).max(200).optional(),
  mode: z.enum(LLD_RUN_MODES),
  instruction: instructionSchema,
  locale: localeSchema,
  modelId: aiModelIdSchema.optional(),
  effort: aiEffortSchema.optional(),
})

export type LldRequestInput = z.output<typeof lldRequestSchema>

/**
 * Payload of the `generate-lld` task. Payloads are stored and shown in the
 * Trigger.dev dashboard, so never a key (spec 45).
 */
export const generateLldPayloadSchema = z.object({
  projectId: idSchema,
  roomId: idSchema,
  /** The components to design, at most 30. */
  nodeIds: z.array(idSchema).min(1).max(LLD_LIMITS.componentsPerRun),
  instruction: instructionSchema,
  locale: localeSchema,
  connectionId: idSchema,
  userId: idSchema,
  modelId: aiModelIdSchema.optional(),
  effort: aiEffortSchema.nullable().optional(),
})

export type GenerateLldPayload = z.output<typeof generateLldPayloadSchema>

export const lldTokenRequestSchema = z.object({ runId: idSchema })

/** Error codes of `POST /api/ai/lld` the client words. */
export const NOTHING_TO_DESIGN = "nothing_to_design"
export const TOO_MANY_COMPONENTS = "too_many_components"

const MAX_LLD_REQUEST_LENGTH = 20_000

function firstIssue(error: z.ZodError): string {
  if (error.issues.some((issue) => issue.path[0] === "modelId" || issue.path[0] === "effort")) {
    return "invalid_model"
  }
  const issue = error.issues[0]
  if (!issue) return "Invalid request body"
  const path = issue.path.join(".")
  return path ? `\`${path}\`: ${issue.message}` : issue.message
}

async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<ParseResult<z.output<T>>> {
  const body = await readJsonObject(request, MAX_LLD_REQUEST_LENGTH)
  if (!body.ok) return body
  const result = schema.safeParse(body.value)
  return result.success ? { ok: true, value: result.data } : { ok: false, error: firstIssue(result.error) }
}

export function parseLldRequestInput(request: Request): Promise<ParseResult<LldRequestInput>> {
  return parseBody(request, lldRequestSchema)
}

export function parseLldTokenInput(request: Request): Promise<ParseResult<{ runId: string }>> {
  return parseBody(request, lldTokenRequestSchema)
}
