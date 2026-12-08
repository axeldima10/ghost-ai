import { aiRunChoiceSchema, type AiRunChoiceRequest } from "@/lib/ai-providers"
import type { Locale } from "@/lib/i18n/config"
import { localeSchema } from "@/lib/i18n/locale-schema"
import { type ParseResult, readJsonObject } from "@/lib/project-input"

/** Longest design prompt accepted. */
export const MAX_DESIGN_PROMPT_LENGTH = 4000

export interface DesignRequestInput {
  prompt: string
  roomId: string
  projectId: string
  /** Language of the AI's labels and summary. */
  locale: Locale
  /** The model and effort asked for (spec 45a); checked against the caller's connection. */
  choice: AiRunChoiceRequest
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== ""
}

/**
 * Design trigger: `{ prompt, roomId }` required, `projectId`, `locale`,
 * `modelId` and `effort` optional (`locale` defaults to English; the model
 * and effort to the connection's defaults). The room ID is the project ID, so
 * a given `projectId` must match it.
 */
export async function parseDesignRequestInput(
  request: Request,
): Promise<ParseResult<DesignRequestInput>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { prompt, roomId, projectId } = body.value
  const locale = localeSchema.safeParse(body.value.locale)
  if (!locale.success) {
    return { ok: false, error: "`locale` must be \"en\" or \"fr\"" }
  }
  const choice = aiRunChoiceSchema.safeParse({
    modelId: body.value.modelId,
    effort: body.value.effort,
  })
  if (!choice.success) {
    return { ok: false, error: "invalid_model" }
  }
  if (!nonEmptyString(prompt)) {
    return { ok: false, error: "`prompt` must be a non-empty string" }
  }
  if (prompt.trim().length > MAX_DESIGN_PROMPT_LENGTH) {
    return {
      ok: false,
      error: `\`prompt\` must be at most ${MAX_DESIGN_PROMPT_LENGTH} characters`,
    }
  }
  if (!nonEmptyString(roomId)) {
    return { ok: false, error: "`roomId` must be a non-empty string" }
  }
  if (projectId !== undefined && !nonEmptyString(projectId)) {
    return { ok: false, error: "`projectId` must be a non-empty string" }
  }
  if (projectId !== undefined && roomId !== projectId) {
    return { ok: false, error: "`roomId` must be the project's room" }
  }
  return {
    ok: true,
    value: {
      prompt: prompt.trim(),
      roomId,
      projectId: roomId,
      locale: locale.data,
      choice: choice.data,
    },
  }
}

/** Design token: `{ runId }`, required. */
export async function parseDesignTokenInput(
  request: Request,
): Promise<ParseResult<{ runId: string }>> {
  const body = await readJsonObject(request)
  if (!body.ok) return body

  const { runId } = body.value
  if (!nonEmptyString(runId)) {
    return { ok: false, error: "`runId` must be a non-empty string" }
  }
  return { ok: true, value: { runId } }
}
