import { z } from "zod"

// AI providers a user can connect (spec 45). Shared by the API, the Trigger.dev
// tasks and the settings dialog, so no `server-only` and no secrets here.
//
// Model IDs checked against each provider's model docs on 2026-12-07
// (platform.claude.com, developers.openai.com, aistudio.google.com). Re-check
// them there when updating this list; do not rely on memory. Recommended
// models (spec 45b) checked against the same docs on 2026-12-08: Anthropic
// "start with Claude Opus 5.5" ($4 / $20 per million tokens; Fable 5.2 is
// $8 / $40), OpenAI's flagship GPT-6.2 Astra ("if you're not sure where to
// start"), Google's Gemini 4 Carbon ("most capable reasoning model", built
// for autonomous multi-step agents). Effort levels
// per model (spec 45a) come from the installed `@ai-sdk/*` packages' model
// metadata (checked on 2026-12-07: `@ai-sdk/anthropic` 4.0.115,
// `@ai-sdk/openai` 4.0.130, `@ai-sdk/google` 4.0.133).

export const AI_PROVIDERS = ["anthropic", "openai", "google", "openai-compatible"] as const

export type AiProvider = (typeof AI_PROVIDERS)[number]

/**
 * Reasoning effort levels (spec 45a), shown as Low, Medium, High and Max.
 * Each provider gets its own option in `lib/ai-model.ts` (`effortOptions`).
 */
export const AI_EFFORTS = ["low", "medium", "high", "max"] as const

export type AiEffort = (typeof AI_EFFORTS)[number]

export function isAiEffort(value: unknown): value is AiEffort {
  return typeof value === "string" && (AI_EFFORTS as readonly string[]).includes(value)
}

/** The effort a run uses when nothing else is chosen (designs and specs). */
export const DEFAULT_AI_EFFORT: AiEffort = "medium"

/**
 * Effort levels offered for OpenAI-compatible models: passed on by the
 * gateway as `reasoning_effort`; some models ignore it ("if the model
 * supports it").
 */
export const COMPATIBLE_EFFORTS: readonly AiEffort[] = ["low", "medium", "high"]

/** All four levels (the provider accepts each one for this model). */
const ALL_EFFORTS: readonly AiEffort[] = AI_EFFORTS
/** Low, Medium and High only. */
const UP_TO_HIGH: readonly AiEffort[] = ["low", "medium", "high"]

export interface AiModelOption {
  /** The provider's API model ID. */
  id: string
  /** Display name (product names are not translated). */
  name: string
  /**
   * Passed the design eval (`npm run eval:design`). Set only after a full
   * scorecard with that model; none has one yet (see `progress-tracker.md`).
   */
  tested: boolean
  /**
   * Effort levels the model accepts; empty for a model without reasoning
   * (the menu then hides effort). Taken from the installed `@ai-sdk/*`
   * model metadata (`reasoningEfforts`, Google `thinkingLevels`; Max is
   * Google's `xhigh`).
   */
  efforts: readonly AiEffort[]
  /**
   * The provider's recommended model (spec 45b): at most one per provider,
   * listed first, picked by default for a new connection. Every other model
   * can still be picked.
   */
  recommended?: true
}

export interface AiProviderInfo {
  id: AiProvider
  /** Display name (not translated). */
  name: string
  /** Where a user creates an API key. */
  keyPageUrl: string | null
  /**
   * Curated models; every one can be picked with one key (spec 45a). Empty
   * for OpenAI-compatible, whose connection keeps the model IDs the user
   * typed (`AiConnectionView.models`).
   */
  models: readonly AiModelOption[]
}

export const AI_PROVIDER_INFO: Record<AiProvider, AiProviderInfo> = {
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    keyPageUrl: "https://platform.claude.com/settings/keys",
    models: [
      {
        id: "claude-opus-5-5",
        name: "Claude Opus 5.5",
        tested: false,
        efforts: ALL_EFFORTS,
        recommended: true,
      },
      { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", tested: false, efforts: ALL_EFFORTS },
      { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", tested: false, efforts: ALL_EFFORTS },
      { id: "claude-fable-5-2", name: "Claude Fable 5.2", tested: false, efforts: ALL_EFFORTS },
    ],
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    keyPageUrl: "https://platform.openai.com/api-keys",
    models: [
      {
        id: "gpt-6.2-astra",
        name: "GPT-6.2 Astra",
        tested: false,
        efforts: ALL_EFFORTS,
        recommended: true,
      },
      { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", tested: false, efforts: ALL_EFFORTS },
      { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", tested: false, efforts: ALL_EFFORTS },
      { id: "gpt-6-luna", name: "GPT-6 Luna", tested: false, efforts: ALL_EFFORTS },
    ],
  },
  google: {
    id: "google",
    name: "Google",
    keyPageUrl: "https://aistudio.google.com/apikey",
    models: [
      {
        id: "gemini-4-carbon",
        name: "Gemini 4 Carbon",
        tested: false,
        efforts: UP_TO_HIGH,
        recommended: true,
      },
      { id: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", tested: false, efforts: ALL_EFFORTS },
      { id: "gemini-4-neon", name: "Gemini 4 Neon", tested: false, efforts: ALL_EFFORTS },
      { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", tested: false, efforts: UP_TO_HIGH },
      { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", tested: false, efforts: UP_TO_HIGH },
    ],
  },
  "openai-compatible": {
    id: "openai-compatible",
    name: "OpenAI-compatible",
    keyPageUrl: null,
    models: [],
  },
}

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === "string" && (AI_PROVIDERS as readonly string[]).includes(value)
}

/** The curated model with this ID, if any. */
export function aiModelOf(provider: AiProvider, modelId: string): AiModelOption | undefined {
  return AI_PROVIDER_INFO[provider].models.find((model) => model.id === modelId)
}

/**
 * The provider's recommended model (spec 45b), or its first model when none
 * is marked; undefined for OpenAI-compatible (free-text model ID).
 */
export function recommendedModelOf(provider: AiProvider): AiModelOption | undefined {
  const models = AI_PROVIDER_INFO[provider].models
  return models.find((model) => model.recommended) ?? models[0]
}

/** A model's display name: the curated name, else its ID. */
export function aiModelName(provider: AiProvider, modelId: string): string {
  return aiModelOf(provider, modelId)?.name ?? modelId
}

export const MAX_AI_KEY_LENGTH = 512
export const MAX_AI_MODEL_ID_LENGTH = 200
export const MAX_AI_BASE_URL_LENGTH = 500
/** Most model IDs an OpenAI-compatible connection keeps (spec 45a). */
export const MAX_SAVED_AI_MODELS = 20

/** A model ID as typed: trimmed, 1 to 200 characters, no spaces. */
export const aiModelIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_AI_MODEL_ID_LENGTH)
  .refine((id) => !/\s/.test(id), "a model ID has no spaces")

export const aiEffortSchema = z.enum(AI_EFFORTS)

/** What decides which models and efforts a connection may run (spec 45a). */
export interface AiConnectionModels {
  provider: AiProvider
  /** The default model. */
  modelId: string
  /** OpenAI-compatible: the saved model IDs (the default among them); else empty. */
  models: readonly string[]
  /** The default effort; null for "Medium where the model has it". */
  effort: AiEffort | null
}

/**
 * The effort levels a model accepts: the curated model's list, Low to High
 * for any OpenAI-compatible ID, none for an unknown model.
 */
export function aiModelEfforts(provider: AiProvider, modelId: string): readonly AiEffort[] {
  if (provider === "openai-compatible") return COMPATIBLE_EFFORTS
  return aiModelOf(provider, modelId)?.efforts ?? []
}

/** The model IDs a connection can pick: the provider's curated models, or the saved IDs. */
export function connectionModelIds(connection: AiConnectionModels): string[] {
  if (connection.provider !== "openai-compatible") {
    return AI_PROVIDER_INFO[connection.provider].models.map((model) => model.id)
  }
  return connection.models.includes(connection.modelId)
    ? [...connection.models]
    : [connection.modelId, ...connection.models]
}

export function connectionAllowsModel(connection: AiConnectionModels, modelId: string): boolean {
  return connectionModelIds(connection).includes(modelId)
}

/**
 * The effort used when none is chosen for this model: the connection's
 * default when the model accepts it, else Medium, else the model's first
 * level; null for a model without effort.
 */
export function fallbackEffort(
  efforts: readonly AiEffort[],
  preferred: AiEffort | null,
): AiEffort | null {
  if (preferred && efforts.includes(preferred)) return preferred
  if (efforts.includes(DEFAULT_AI_EFFORT)) return DEFAULT_AI_EFFORT
  return efforts[0] ?? null
}

/** The model and effort one run uses. */
export interface AiRunChoice {
  modelId: string
  /** Null for a model without effort. */
  effort: AiEffort | null
}

/**
 * What a run asks for (`POST /api/ai/design` and `/api/ai/spec`): both
 * optional, missing values fall back to the connection's defaults.
 */
export const aiRunChoiceSchema = z.object({
  modelId: aiModelIdSchema.optional(),
  effort: aiEffortSchema.optional(),
})

export type AiRunChoiceRequest = z.output<typeof aiRunChoiceSchema>

/**
 * The run's model and effort, checked against the caller's connection: a
 * curated model of the provider (or one of the saved OpenAI-compatible IDs)
 * and an effort that model accepts. Null when the request is not allowed
 * (the routes answer `invalid_model`).
 */
export function resolveRunChoice(
  connection: AiConnectionModels,
  requested: AiRunChoiceRequest,
): AiRunChoice | null {
  const modelId = requested.modelId ?? connection.modelId
  if (!connectionAllowsModel(connection, modelId)) return null
  const efforts = aiModelEfforts(connection.provider, modelId)
  if (requested.effort !== undefined) {
    return efforts.includes(requested.effort) ? { modelId, effort: requested.effort } : null
  }
  return { modelId, effort: fallbackEffort(efforts, connection.effort) }
}

/** The error code design and spec routes answer with 400 for a model or effort not allowed. */
export const INVALID_MODEL = "invalid_model"

/** IPv4 ranges a base URL must not point at (loopback, private, link-local). */
function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false
  }
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

/**
 * Why a base URL is refused, or null when it is usable: HTTPS, a public host
 * name (runs happen on Trigger.dev's servers and the test on ours, so local
 * and private addresses are both unreachable and not ours to probe), no
 * credentials, query or fragment.
 */
export function baseUrlProblem(value: string): "invalid" | "not_https" | "private_host" | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return "invalid"
  }
  if (url.protocol !== "https:") return "not_https"
  if (url.username || url.password || url.search || url.hash) return "invalid"
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".") ||
    host.includes(":") || // IPv6 literals: refused rather than classified.
    isPrivateIpv4(host)
  ) {
    return "private_host"
  }
  return null
}

/** A base URL without its trailing slashes (the SDK appends `/chat/completions`). */
export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "")
}

/**
 * Body of `PUT /api/ai/connection`. `apiKey` may be left out to keep the
 * stored key (changing the model), but only when the provider and base URL
 * stay the same; the route answers `key_required` otherwise. Every save is
 * tested with the key that will be stored.
 */
export const aiConnectionInputSchema = z
  .object({
    provider: z.enum(AI_PROVIDERS),
    modelId: aiModelIdSchema,
    /** The default effort; absent or null for Medium where the model has it. */
    effort: aiEffortSchema.nullable().optional(),
    baseUrl: z.string().trim().max(MAX_AI_BASE_URL_LENGTH).optional(),
    apiKey: z
      .string()
      .trim()
      .min(1)
      .max(MAX_AI_KEY_LENGTH)
      .refine((key) => !/\s/.test(key), "`apiKey` must not contain spaces")
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.effort && !aiModelEfforts(value.provider, value.modelId).includes(value.effort)) {
      ctx.addIssue({ code: "custom", path: ["effort"], message: "effort not offered" })
    }
    if (value.provider === "openai-compatible") {
      const problem = value.baseUrl ? baseUrlProblem(value.baseUrl) : "invalid"
      if (problem) {
        ctx.addIssue({ code: "custom", path: ["baseUrl"], message: problem })
      }
      return
    }
    if (value.baseUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["baseUrl"],
        message: "only OpenAI-compatible connections take a base URL",
      })
    }
    if (!aiModelOf(value.provider, value.modelId)) {
      ctx.addIssue({ code: "custom", path: ["modelId"], message: "unknown model" })
    }
  })
  .transform((value) => ({
    ...value,
    effort: value.effort ?? null,
    baseUrl:
      value.provider === "openai-compatible" && value.baseUrl
        ? normalizeBaseUrl(value.baseUrl)
        : null,
  }))

export type AiConnectionInput = z.output<typeof aiConnectionInputSchema>

/**
 * Body of `PATCH /api/ai/connection` (spec 45a): the defaults and the saved
 * OpenAI-compatible model IDs, changed without a test call or the key.
 * `addModel` saves one more ID (OpenAI-compatible only), `removeModel`
 * drops one (never the last). Checked against the stored connection by
 * `applyConnectionChanges`.
 */
export const aiConnectionChangesSchema = z
  .object({
    modelId: aiModelIdSchema.optional(),
    effort: aiEffortSchema.nullable().optional(),
    addModel: aiModelIdSchema.optional(),
    removeModel: aiModelIdSchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), "nothing to change")

export type AiConnectionChanges = z.output<typeof aiConnectionChangesSchema>

/**
 * A connection's models and defaults after `changes`, or why they are
 * refused: `invalid_model` (an ID or effort not allowed, removing the last
 * saved ID, adding to a curated provider) or `too_many_models`. Removing
 * the default model makes the first remaining ID the default; an effort the
 * new default model does not accept falls back like a run does.
 */
export function applyConnectionChanges(
  connection: AiConnectionModels,
  changes: AiConnectionChanges,
): { ok: true; value: AiConnectionModels } | { ok: false; error: "invalid_model" | "too_many_models" } {
  const isCompatible = connection.provider === "openai-compatible"
  let models = isCompatible ? connectionModelIds(connection) : []
  if (changes.addModel !== undefined) {
    if (!isCompatible) return { ok: false, error: "invalid_model" }
    if (!models.includes(changes.addModel)) {
      if (models.length >= MAX_SAVED_AI_MODELS) return { ok: false, error: "too_many_models" }
      models = [...models, changes.addModel]
    }
  }
  if (changes.removeModel !== undefined) {
    if (!isCompatible || !models.includes(changes.removeModel) || models.length <= 1) {
      return { ok: false, error: "invalid_model" }
    }
    models = models.filter((id) => id !== changes.removeModel)
  }
  const isAllowed = (id: string) =>
    isCompatible ? models.includes(id) : aiModelOf(connection.provider, id) !== undefined
  let modelId = changes.modelId ?? connection.modelId
  // The default model was just removed: the first remaining ID replaces it.
  if (changes.modelId === undefined && !isAllowed(modelId)) modelId = models[0] ?? modelId
  if (!isAllowed(modelId)) return { ok: false, error: "invalid_model" }
  const efforts = aiModelEfforts(connection.provider, modelId)
  let effort = changes.effort === undefined ? connection.effort : changes.effort
  if (effort !== null && !efforts.includes(effort)) {
    if (changes.effort !== undefined && changes.effort !== null) {
      return { ok: false, error: "invalid_model" }
    }
    effort = fallbackEffort(efforts, null)
  }
  return { ok: true, value: { ...connection, models, modelId, effort } }
}

/** What `GET` / `PUT /api/ai/connection` answer: never the key. */
export interface AiConnectionView extends AiConnectionModels {
  baseUrl: string | null
  /** The key's last 4 characters. */
  keyHint: string
  /** When the connection last passed the test (ISO). */
  verifiedAt: string
}

/**
 * Why a connection test or a run failed, for the UI to word
 * (`aiSettings.errors.*`, `ai.status.codes.*`).
 */
export const AI_PROVIDER_FAILURES = [
  "invalid_key",
  "no_credits",
  "rate_limited",
  "model_not_found",
  "no_tool_calls",
  "unreachable",
  "provider_error",
] as const

export type AiProviderFailure = (typeof AI_PROVIDER_FAILURES)[number]

export function isAiProviderFailure(value: unknown): value is AiProviderFailure {
  return typeof value === "string" && (AI_PROVIDER_FAILURES as readonly string[]).includes(value)
}

/** The error code design and spec routes answer with 409 when the caller has no connection. */
export const AI_NOT_CONNECTED = "ai_not_connected"
