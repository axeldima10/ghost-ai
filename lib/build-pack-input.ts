import { z } from "zod"

import { aiEffortSchema, aiModelIdSchema } from "@/lib/ai-providers"
import { localeSchema } from "@/lib/i18n/locale-schema"
import { type ParseResult, readJsonObject } from "@/lib/project-input"

// Input of build pack generation (spec 46), shared by `POST /api/ai/build-pack`
// (request body), the `generate-build-pack` task (payload) and the
// questionnaire. No `server-only`: the task and the client import it too.

/** How a pack lays out its files. */
export const BUILD_PACK_LAYOUTS = ["split", "single"] as const

export type BuildPackLayout = (typeof BUILD_PACK_LAYOUTS)[number]

export const DEFAULT_BUILD_PACK_LAYOUT: BuildPackLayout = "split"

export function isBuildPackLayout(value: unknown): value is BuildPackLayout {
  return typeof value === "string" && (BUILD_PACK_LAYOUTS as readonly string[]).includes(value)
}

/** The questionnaire's free-text questions, in the order they are asked. */
export const BUILD_PACK_QUESTIONS = ["purpose", "users", "stack", "scope", "constraints"] as const

export type BuildPackQuestion = (typeof BUILD_PACK_QUESTIONS)[number]

/** Longest answer to one question, in characters. */
export const MAX_BUILD_PACK_ANSWER_LENGTH = 1000

/** Longest the stored answers may be, as JSON, in characters. */
export const MAX_BUILD_PACK_ANSWERS_LENGTH = 6000

const answerSchema = z
  .string()
  .trim()
  .max(MAX_BUILD_PACK_ANSWER_LENGTH)
  .optional()
  // An empty answer is no answer.
  .transform((value) => (value ? value : undefined))

/**
 * The questionnaire's answers: every text answer optional (≤ 1 000
 * characters), the layout required. Stored with the pack (≤ 6 000
 * characters as JSON) and used to prefill the next questionnaire.
 */
export const buildPackAnswersSchema = z
  .object({
    /** What the product is for, in one or two sentences. */
    purpose: answerSchema,
    /** Who uses it and the expected scale. */
    users: answerSchema,
    /** Preferred stack: frontend and backend languages and frameworks, hosting. */
    stack: answerSchema,
    /** What the first version must include and what can wait. */
    scope: answerSchema,
    /** Budget, compliance, deadlines, existing systems. */
    constraints: answerSchema,
    layout: z.enum(BUILD_PACK_LAYOUTS),
  })
  .transform((answers) => {
    // Undefined answers are left out, so the stored JSON holds only answers.
    const kept: BuildPackAnswers = { layout: answers.layout }
    for (const question of BUILD_PACK_QUESTIONS) {
      const value = answers[question]
      if (value) kept[question] = value
    }
    return kept
  })
  .refine((answers) => JSON.stringify(answers).length <= MAX_BUILD_PACK_ANSWERS_LENGTH, {
    message: `The answers must fit in ${MAX_BUILD_PACK_ANSWERS_LENGTH} characters`,
  })

/** A `type` alias: the answers are stored as Prisma JSON. */
export type BuildPackAnswers = {
  [Q in BuildPackQuestion]?: string
} & { layout: BuildPackLayout }

const idSchema = z.string().trim().min(1).max(200)

/**
 * Body of `POST /api/ai/build-pack`. The project comes from `roomId`, never
 * the client; the task reads the canvas, the chat and the latest spec itself.
 */
export const buildPackRequestSchema = z.object({
  roomId: idSchema,
  answers: buildPackAnswersSchema,
  locale: localeSchema,
  modelId: aiModelIdSchema.optional(),
  effort: aiEffortSchema.optional(),
})

export type BuildPackRequestInput = z.output<typeof buildPackRequestSchema>

/**
 * Payload of the `generate-build-pack` task. Payloads are stored and shown
 * in the Trigger.dev dashboard, so never a key: the task loads the
 * starter's connection itself (spec 45).
 */
export const generateBuildPackPayloadSchema = z.object({
  projectId: idSchema,
  roomId: idSchema,
  answers: buildPackAnswersSchema,
  locale: localeSchema,
  connectionId: idSchema,
  userId: idSchema,
  modelId: aiModelIdSchema.optional(),
  effort: aiEffortSchema.nullable().optional(),
})

export type GenerateBuildPackPayload = z.output<typeof generateBuildPackPayloadSchema>

/** Body of `POST /api/ai/build-pack/token`. */
export const buildPackTokenRequestSchema = z.object({ runId: idSchema })

/** Longest request body accepted, in characters. */
const MAX_BUILD_PACK_REQUEST_LENGTH = 20_000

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
): Promise<ParseResult<z.output<T>>> {
  const body = await readJsonObject(request, MAX_BUILD_PACK_REQUEST_LENGTH)
  if (!body.ok) return body
  const result = schema.safeParse(body.value)
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, error: firstIssue(result.error) }
}

/** Build pack trigger: `{ roomId, answers }` required, `locale`, `modelId`, `effort` optional. */
export function parseBuildPackRequestInput(
  request: Request,
): Promise<ParseResult<BuildPackRequestInput>> {
  return parseBody(request, buildPackRequestSchema)
}

/** Build pack token: `{ runId }`, required. */
export function parseBuildPackTokenInput(
  request: Request,
): Promise<ParseResult<{ runId: string }>> {
  return parseBody(request, buildPackTokenRequestSchema)
}

/** Stored answers read back from Prisma JSON, or null when they no longer parse. */
export function parseStoredBuildPackAnswers(value: unknown): BuildPackAnswers | null {
  const result = buildPackAnswersSchema.safeParse(value)
  return result.success ? result.data : null
}
