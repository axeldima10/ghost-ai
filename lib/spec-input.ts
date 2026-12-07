import { z } from "zod"

import { aiEffortSchema, aiModelIdSchema } from "@/lib/ai-providers"
import { MAX_SNAPSHOT_ITEMS, parseCanvasSnapshot } from "@/lib/canvas-snapshot"
import { localeSchema } from "@/lib/i18n/locale-schema"
import { type ParseResult, readJsonObject } from "@/lib/project-input"
import { aiChatMessageSchema } from "@/types/tasks"

// Input of spec generation, shared by `POST /api/ai/spec` (request body) and
// the `generate-spec` Trigger.dev task (payload). No `server-only`: the task
// imports these schemas too.

/** Most chat messages sent as context for one spec. */
export const MAX_SPEC_CHAT_MESSAGES = 200

/** Longest request body accepted, in characters (same cap as canvas saves). */
export const MAX_SPEC_REQUEST_LENGTH = 4_000_000

const idSchema = z.string().trim().min(1).max(200)

const specContextShape = {
  roomId: idSchema,
  /** The room's AI chat, oldest first (`AiChatMessage`s from `ai-chat`). */
  chatHistory: z.array(aiChatMessageSchema).max(MAX_SPEC_CHAT_MESSAGES),
  /** Canvas nodes; validated as a whole with `edges` below. */
  nodes: z.array(z.unknown()).max(MAX_SNAPSHOT_ITEMS),
  edges: z.array(z.unknown()).max(MAX_SNAPSHOT_ITEMS),
  /** Language the spec is written in; English when absent. */
  locale: localeSchema,
}

/**
 * Checks `nodes` and `edges` against the canvas schema and keeps only the
 * persisted fields (no selection, drag or measurement state).
 */
function withCanvas<T extends { nodes: unknown[]; edges: unknown[] }>(
  value: T,
  ctx: z.RefinementCtx,
) {
  const canvas = parseCanvasSnapshot({ nodes: value.nodes, edges: value.edges })
  if (!canvas) {
    ctx.addIssue({
      code: "custom",
      path: ["nodes"],
      message: "`nodes` and `edges` must be canvas nodes and edges",
    })
    return z.NEVER
  }
  return { ...value, nodes: canvas.nodes, edges: canvas.edges }
}

/**
 * Body of `POST /api/ai/spec`. The project comes from `roomId`, never the
 * client. `modelId` and `effort` (spec 45a) are optional and checked
 * against the caller's connection by the route.
 */
export const specRequestSchema = z
  .object({
    ...specContextShape,
    modelId: aiModelIdSchema.optional(),
    effort: aiEffortSchema.optional(),
  })
  .transform(withCanvas)

export type SpecRequestInput = z.output<typeof specRequestSchema>

/**
 * Payload of the `generate-spec` task: the request plus the verified project
 * and the starter's connection. Payloads are stored and shown in the
 * Trigger.dev dashboard, so never a key.
 */
export const generateSpecPayloadSchema = z
  .object({
    projectId: idSchema,
    /** The starter's `AiConnection` (spec 45); the task loads its key itself. */
    connectionId: idSchema,
    /** Clerk user ID of the starter; the connection must belong to them. */
    userId: idSchema,
    /**
     * The model and effort for this run (spec 45a), checked by the route;
     * the task checks the model again against the connection. Absent in
     * runs started before 45a (the connection's default model then).
     */
    modelId: aiModelIdSchema.optional(),
    effort: aiEffortSchema.nullable().optional(),
    ...specContextShape,
  })
  .transform(withCanvas)

export type GenerateSpecPayload = z.output<typeof generateSpecPayloadSchema>

/** Body of `POST /api/ai/spec/token`. */
export const specTokenRequestSchema = z.object({ runId: idSchema })

/**
 * `` `path`: message `` for the first issue, as a 400 error message; a
 * malformed `modelId` or `effort` is `invalid_model` (spec 45a).
 */
function firstIssue(error: z.ZodError): string {
  if (error.issues.some((issue) => issue.path[0] === "modelId" || issue.path[0] === "effort")) {
    return "invalid_model"
  }
  const issue = error.issues[0]
  if (!issue) return "Invalid request body"
  const path = issue.path.join(".")
  return path ? `\`${path}\`: ${issue.message}` : issue.message
}

async function parseBody<T extends z.ZodType>(
  request: Request,
  schema: T,
  maxLength?: number,
): Promise<ParseResult<z.output<T>>> {
  const body = await readJsonObject(request, maxLength)
  if (!body.ok) return body
  const result = schema.safeParse(body.value)
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, error: firstIssue(result.error) }
}

/**
 * Spec trigger: `{ roomId, chatHistory, nodes, edges }` required, `locale`,
 * `modelId` and `effort` optional.
 */
export function parseSpecRequestInput(
  request: Request,
): Promise<ParseResult<SpecRequestInput>> {
  return parseBody(request, specRequestSchema, MAX_SPEC_REQUEST_LENGTH)
}

/** Spec token: `{ runId }`, required. */
export function parseSpecTokenInput(
  request: Request,
): Promise<ParseResult<{ runId: string }>> {
  return parseBody(request, specTokenRequestSchema)
}
