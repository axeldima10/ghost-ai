import { badRequest, jsonError, unauthorized } from "@/lib/api-response"
import { testAiConnection } from "@/lib/ai-connection-test"
import {
  deleteAiConnection,
  getAiConnectionModels,
  getAiConnectionView,
  loadAiConnectionWithKey,
  saveAiConnection,
  updateAiConnectionModels,
  type StoredAiConnection,
} from "@/lib/ai-connections"
import { AiKeyConfigError, AiKeyDecryptError } from "@/lib/ai-key-crypto"
import type { LanguageModelConnection } from "@/lib/ai-model"
import {
  aiConnectionChangesSchema,
  aiConnectionInputSchema,
  applyConnectionChanges,
  AI_NOT_CONNECTED,
  MAX_SAVED_AI_MODELS,
} from "@/lib/ai-providers"
import { readJsonObject } from "@/lib/project-input"
import { getCurrentIdentity } from "@/lib/project-access"

// The signed-in user's own AI connection (spec 45). Never answers the key:
// `GET` and `PUT` return `AiConnectionView` (`{ connection }`, null when
// there is none). Errors are codes the settings dialog words
// (`aiSettings.errors.*`): 400 `invalid_input` | `invalid_base_url` |
// `not_https` | `private_host` | `key_required`, 422 with a provider failure
// (`invalid_key`, `no_credits`, `rate_limited`, `model_not_found`,
// `no_tool_calls`, `unreachable`, `provider_error`), 500 `not_configured`.
// `PATCH` (spec 45a) changes the default model and effort and the saved
// OpenAI-compatible model IDs without a test call: 400 `invalid_input` |
// `invalid_model` | `too_many_models`, 404 `ai_not_connected`.

/** Longest request body accepted (a key, a model ID and a URL). */
const MAX_BODY_LENGTH = 4_000

const notConfigured = () => jsonError(500, "not_configured")

export async function GET() {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()
  const connection = await getAiConnectionView(identity.userId)
  return Response.json({ connection }, { headers: { "Cache-Control": "private, no-store" } })
}

/** Tests the connection first; saves it only when the test passes. */
export async function PUT(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const body = await readJsonObject(request, MAX_BODY_LENGTH)
  if (!body.ok) return badRequest("invalid_input")
  const parsed = aiConnectionInputSchema.safeParse(body.value)
  if (!parsed.success) {
    const baseUrlIssue = parsed.error.issues.find((issue) => issue.path[0] === "baseUrl")
    const code =
      baseUrlIssue && ["not_https", "private_host"].includes(baseUrlIssue.message)
        ? baseUrlIssue.message
        : baseUrlIssue
          ? "invalid_base_url"
          : "invalid_input"
    return badRequest(code)
  }
  const input = parsed.data

  let stored: StoredAiConnection | null = null
  try {
    stored = await loadAiConnectionWithKey(identity.userId)
  } catch (error) {
    if (error instanceof AiKeyConfigError) return notConfigured()
    // An unreadable stored key: only a new key can save.
    if (!(error instanceof AiKeyDecryptError)) throw error
  }
  const isSameEndpoint =
    stored !== null && stored.provider === input.provider && stored.baseUrl === input.baseUrl

  let apiKey = input.apiKey
  if (!apiKey) {
    // Keep the stored key, only for the same provider and base URL: a key
    // is never sent to a host it was not entered for.
    if (!stored || !isSameEndpoint) return badRequest("key_required")
    apiKey = stored.apiKey
  }

  // OpenAI-compatible: the saved model IDs stay for the same base URL, and
  // the tested model joins them (spec 45a).
  let models: string[] = []
  if (input.provider === "openai-compatible") {
    const kept = isSameEndpoint && stored ? stored.models : []
    models = kept.includes(input.modelId) ? kept : [...kept, input.modelId]
    if (models.length > MAX_SAVED_AI_MODELS) return badRequest("too_many_models")
  }

  const connection: LanguageModelConnection = {
    provider: input.provider,
    modelId: input.modelId,
    baseUrl: input.baseUrl,
    apiKey,
  }
  const failure = await testAiConnection(connection)
  if (failure) return jsonError(422, failure)

  try {
    const saved = await saveAiConnection(identity.userId, {
      ...connection,
      models,
      effort: input.effort,
    })
    return Response.json({ connection: saved })
  } catch (error) {
    if (error instanceof AiKeyConfigError) return notConfigured()
    // The error may describe the row being written: log its name only.
    console.error("Saving the AI connection failed", {
      error: error instanceof Error ? error.name : "unknown",
    })
    return jsonError(500, "save_failed")
  }
}

/**
 * Changes the defaults or the saved OpenAI-compatible model IDs (spec 45a).
 * Switching models never asks for the key again and makes no test call: a
 * model that cannot run fails the run with a reason.
 */
export async function PATCH(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const body = await readJsonObject(request, MAX_BODY_LENGTH)
  if (!body.ok) return badRequest("invalid_input")
  const parsed = aiConnectionChangesSchema.safeParse(body.value)
  if (!parsed.success) return badRequest("invalid_input")

  const current = await getAiConnectionModels(identity.userId)
  if (!current) return jsonError(404, AI_NOT_CONNECTED)
  const next = applyConnectionChanges(current, parsed.data)
  if (!next.ok) return badRequest(next.error)

  try {
    const saved = await updateAiConnectionModels(identity.userId, next.value)
    return Response.json({ connection: saved })
  } catch (error) {
    console.error("Updating the AI connection failed", {
      error: error instanceof Error ? error.name : "unknown",
    })
    return jsonError(500, "save_failed")
  }
}

export async function DELETE() {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()
  await deleteAiConnection(identity.userId)
  return new Response(null, { status: 204 })
}
