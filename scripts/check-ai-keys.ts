/**
 * Offline checks for spec 45 (bring your own key): `npm run ai:check`.
 *
 * - key encryption round-trips, uses a fresh IV each time, and rejects any
 *   tampered, truncated or foreign ciphertext, and a missing or bad secret
 * - provider errors are classified into the reasons the UI words
 * - a failed run keeps no provider text (which can quote part of the key)
 * - connection input: curated models, HTTPS public base URLs only
 * - models and effort (spec 45a): which model and effort a run may use, the
 *   fallbacks, saved OpenAI-compatible IDs, the request parsers' `invalid_model`,
 *   and the effort each provider receives on the wire (captured from a stubbed
 *   `fetch`, no provider called)
 * - recommended models (spec 45b): exactly one per curated provider, listed
 *   first, returned by `recommendedModelOf`; none for OpenAI-compatible
 *
 * Calls no provider and needs no environment variables.
 */
import { randomBytes } from "node:crypto"

import { APICallError, generateText, RetryError } from "ai"

import {
  aiKeyHint,
  AiKeyConfigError,
  AiKeyDecryptError,
  decryptAiKey,
  encryptAiKey,
} from "@/lib/ai-key-crypto"
import { classifyAiProviderError } from "@/lib/ai-provider-errors"
import { createLanguageModel } from "@/lib/ai-model"
import {
  AI_EFFORTS,
  AI_PROVIDER_INFO,
  AI_PROVIDERS,
  aiConnectionChangesSchema,
  aiConnectionInputSchema,
  applyConnectionChanges,
  baseUrlProblem,
  recommendedModelOf,
  resolveRunChoice,
  type AiConnectionModels,
  type AiEffort,
  type AiProvider,
} from "@/lib/ai-providers"
import { parseDesignRequestInput } from "@/lib/design-input"
import { parsePendingStart } from "@/lib/pending-start"
import { generateSpecPayloadSchema, parseSpecRequestInput } from "@/lib/spec-input"
import { runFailureOf } from "@/trigger/ai/run-failure"
import { AiNotConnectedError, RunModelNotAllowedError } from "@/trigger/ai/run-model"

let failures = 0
let passes = 0

function check(name: string, condition: boolean): void {
  if (condition) {
    passes += 1
  } else {
    failures += 1
    console.error(`✗ ${name}`)
  }
}

function throwsWith(fn: () => unknown, type: new (...args: never[]) => Error): boolean {
  try {
    fn()
    return false
  } catch (error) {
    return error instanceof type
  }
}

const secret = randomBytes(32).toString("base64")
const otherSecret = randomBytes(32).toString("base64")
const apiKey = "sk-test-1234567890abcdefXYZ9"

// Encryption
const stored = encryptAiKey(apiKey, secret)
check("round-trip", decryptAiKey(stored, secret) === apiKey)
check("versioned", stored.startsWith("v1:") && stored.split(":").length === 4)
check("ciphertext does not contain the key", !stored.includes(apiKey) && !stored.includes("abcdef"))
check("fresh IV each time", encryptAiKey(apiKey, secret) !== stored)
check("unicode round-trip", decryptAiKey(encryptAiKey("clé-ünï", secret), secret) === "clé-ünï")

function flipFirstByte(part: string): string {
  const bytes = Buffer.from(part, "base64")
  bytes[0] ^= 0x01
  return bytes.toString("base64")
}
const parts = stored.split(":")
for (const [index, name] of [
  [1, "IV"],
  [2, "auth tag"],
  [3, "ciphertext"],
] as const) {
  const tampered = parts.map((part, i) => (i === index ? flipFirstByte(part) : part)).join(":")
  check(`tampered ${name} rejected`, throwsWith(() => decryptAiKey(tampered, secret), AiKeyDecryptError))
}
const truncated = [...parts.slice(0, 3), Buffer.from(parts[3], "base64").subarray(1).toString("base64")].join(":")
check("truncated ciphertext rejected", throwsWith(() => decryptAiKey(truncated, secret), AiKeyDecryptError))
check("wrong secret rejected", throwsWith(() => decryptAiKey(stored, otherSecret), AiKeyDecryptError))
check("unknown version rejected", throwsWith(() => decryptAiKey(`v2${stored.slice(2)}`, secret), AiKeyDecryptError))
check("garbage rejected", throwsWith(() => decryptAiKey("not-a-key", secret), AiKeyDecryptError))
check("missing secret refused", throwsWith(() => encryptAiKey(apiKey, ""), AiKeyConfigError))
check(
  "short secret refused",
  throwsWith(() => encryptAiKey(apiKey, randomBytes(16).toString("base64")), AiKeyConfigError),
)
check("hint is the last 4", aiKeyHint(apiKey) === "XYZ9")

// Provider errors
function callError(statusCode: number | undefined, body = "", message = "error"): APICallError {
  return new APICallError({
    message,
    url: "https://provider.example/v1/messages",
    requestBodyValues: {},
    statusCode,
    responseBody: body,
    isRetryable: false,
  })
}
const cases: [string, unknown, string][] = [
  ["401", callError(401), "invalid_key"],
  ["403", callError(403, '{"error":"permission denied"}'), "invalid_key"],
  ["Google bad key (400)", callError(400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}'), "invalid_key"],
  ["Anthropic low balance (400)", callError(400, '{"error":{"message":"Your credit balance is too low"}}'), "no_credits"],
  ["402", callError(402), "no_credits"],
  ["OpenAI insufficient_quota (429)", callError(429, '{"error":{"code":"insufficient_quota"}}'), "no_credits"],
  ["plain 429", callError(429, '{"error":"rate limit"}'), "rate_limited"],
  ["404", callError(404, '{"error":{"type":"not_found_error"}}'), "model_not_found"],
  ["400 unknown model", callError(400, '{"error":"The model `x` does not exist"}'), "model_not_found"],
  ["400 tools unsupported", callError(400, '{"error":"tools are not supported for this model"}'), "no_tool_calls"],
  ["network (no status)", callError(undefined, "", "Cannot connect to API: getaddrinfo ENOTFOUND"), "unreachable"],
  ["fetch failed", new TypeError("fetch failed"), "unreachable"],
  ["500", callError(500), "provider_error"],
  ["retry wrapper", new RetryError({ message: "retries", reason: "maxRetriesExceeded", errors: [callError(401)] }), "invalid_key"],
]
for (const [name, error, expected] of cases) {
  const actual = classifyAiProviderError(error)
  check(`classify ${name} → ${expected} (got ${actual})`, actual === expected)
}

// A failed run keeps no provider text
const leaky = callError(401, `{"error":"Incorrect API key provided: ${apiKey}"}`, `Incorrect API key provided: ${apiKey}`)
const failure = runFailureOf(leaky)
check("run failure reason", failure.reason === "invalid_key" && failure.final)
check(
  "run failure error holds no provider text",
  !failure.error.message.includes(apiKey) && !failure.error.message.includes("Incorrect") && !(failure.error.stack ?? "").includes(apiKey),
)
check("not connected is final", runFailureOf(new AiNotConnectedError()).reason === "ai_not_connected")
check("decrypt failure is not_configured", runFailureOf(new AiKeyDecryptError()).reason === "not_configured")
const own = new Error("Liveblocks room missing")
check("own errors are kept", runFailureOf(own).reason === "other" && runFailureOf(own).error === own)
check("rate limit is retried", runFailureOf(callError(429)).final === false)

// Connection input
const parse = (value: unknown) => aiConnectionInputSchema.safeParse(value)
check("curated model accepted", parse({ provider: "anthropic", modelId: "claude-sonnet-5-5", apiKey }).success)
check("unknown model refused", !parse({ provider: "openai", modelId: "gpt-0", apiKey }).success)
check("key with spaces refused", !parse({ provider: "google", modelId: "gemini-4-hydrogen", apiKey: "a b" }).success)
check("key may be omitted (keep stored)", parse({ provider: "google", modelId: "gemini-4-hydrogen" }).success)
check(
  "base URL only for compatible",
  !parse({ provider: "openai", modelId: "gpt-6.2-sol", baseUrl: "https://x.example/v1", apiKey }).success,
)
const compatible = parse({ provider: "openai-compatible", modelId: "vendor/model", baseUrl: "https://gateway.example.com/v1/", apiKey })
check("compatible free-text model, trailing slash dropped", compatible.success && compatible.data.baseUrl === "https://gateway.example.com/v1")
check("compatible needs a base URL", !parse({ provider: "openai-compatible", modelId: "m", apiKey }).success)
for (const [url, expected] of [
  ["https://openrouter.ai/api/v1", null],
  ["http://openrouter.ai/api/v1", "not_https"],
  ["https://localhost:8080/v1", "private_host"],
  ["https://127.0.0.1/v1", "private_host"],
  ["https://10.0.0.5/v1", "private_host"],
  ["https://192.168.1.10/v1", "private_host"],
  ["https://169.254.169.254/latest", "private_host"],
  ["https://[::1]/v1", "private_host"],
  ["https://ollama.local/v1", "private_host"],
  ["https://intranet/v1", "private_host"],
  ["https://user:pass@gateway.example.com/v1", "invalid"],
  ["not a url", "invalid"],
] as const) {
  const actual = baseUrlProblem(url)
  check(`base URL ${url} → ${expected} (got ${actual})`, actual === expected)
}

// Models and effort (spec 45a)
for (const provider of AI_PROVIDERS) {
  for (const model of AI_PROVIDER_INFO[provider].models) {
    check(
      `${model.id}: efforts are known levels, Medium included`,
      model.efforts.every((level) => (AI_EFFORTS as readonly string[]).includes(level)) &&
        model.efforts.includes("medium"),
    )
  }
}

// Recommended models (spec 45b)
for (const provider of AI_PROVIDERS) {
  const models = AI_PROVIDER_INFO[provider].models
  const recommended = models.filter((model) => model.recommended)
  if (provider === "openai-compatible") {
    check("openai-compatible: no recommended model", recommendedModelOf(provider) === undefined)
    continue
  }
  check(`${provider}: exactly one recommended model`, recommended.length === 1)
  check(`${provider}: the recommended model is listed first`, models[0]?.recommended === true)
  check(`${provider}: recommendedModelOf returns it`, recommendedModelOf(provider) === recommended[0])
}
check("anthropic recommends Claude Opus 5.5", recommendedModelOf("anthropic")?.id === "claude-opus-5-5")
check(
  "Claude Fable 5.2 stays in the list",
  AI_PROVIDER_INFO.anthropic.models.some((model) => model.id === "claude-fable-5-2"),
)
const claude: AiConnectionModels = { provider: "anthropic", modelId: "claude-sonnet-5-5", models: [], effort: null }
const gemini: AiConnectionModels = { provider: "google", modelId: "gemini-4-neon", models: [], effort: "max" }
const gateway: AiConnectionModels = {
  provider: "openai-compatible",
  modelId: "vendor/a",
  models: ["vendor/a", "vendor/b"],
  effort: null,
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
check("run defaults: default model, Medium", same(resolveRunChoice(claude, {}), { modelId: "claude-sonnet-5-5", effort: "medium" }))
check("run: another curated model, same key", same(resolveRunChoice(claude, { modelId: "claude-opus-5-5", effort: "max" }), { modelId: "claude-opus-5-5", effort: "max" }))
check("run: model of another provider refused", resolveRunChoice(claude, { modelId: "gpt-6.2-sol" }) === null)
check("run: unknown model refused", resolveRunChoice(claude, { modelId: "claude-9" }) === null)
check("run: Max where the model has it", same(resolveRunChoice(gemini, {}), { modelId: "gemini-4-neon", effort: "max" }))
check("run: Max refused where the model lacks it", resolveRunChoice(gemini, { modelId: "gemini-4-carbon", effort: "max" }) === null)
check("run: default Max falls back to Medium", same(resolveRunChoice(gemini, { modelId: "gemini-4-carbon" }), { modelId: "gemini-4-carbon", effort: "medium" }))
check("run: saved compatible ID", same(resolveRunChoice(gateway, { modelId: "vendor/b", effort: "high" }), { modelId: "vendor/b", effort: "high" }))
check("run: unsaved compatible ID refused", resolveRunChoice(gateway, { modelId: "vendor/c" }) === null)
check("run: compatible Max refused", resolveRunChoice(gateway, { effort: "max" }) === null)

const change = (connection: AiConnectionModels, value: unknown) => {
  const parsed = aiConnectionChangesSchema.safeParse(value)
  return parsed.success ? applyConnectionChanges(connection, parsed.data) : null
}
const added = change(gateway, { addModel: "vendor/c" })
check("add a compatible ID", added?.ok === true && same(added.value.models, ["vendor/a", "vendor/b", "vendor/c"]))
check("add to a curated provider refused", same(change(claude, { addModel: "x" }), { ok: false, error: "invalid_model" }))
const full: AiConnectionModels = { ...gateway, models: Array.from({ length: 20 }, (_, i) => `m/${i}`), modelId: "m/0" }
check("21st ID refused", same(change(full, { addModel: "m/x" }), { ok: false, error: "too_many_models" }))
const removed = change(gateway, { removeModel: "vendor/a" })
check("removing the default picks the next", removed?.ok === true && removed.value.modelId === "vendor/b" && same(removed.value.models, ["vendor/b"]))
check("last ID cannot be removed", same(change({ ...gateway, models: ["vendor/a"] }, { removeModel: "vendor/a" }), { ok: false, error: "invalid_model" }))
check("ID with spaces refused", change(gateway, { addModel: "a b" }) === null)
check("empty change refused", change(gateway, {}) === null)
const switched = change(gemini, { modelId: "gemini-4-carbon" })
check("default effort follows the model", switched?.ok === true && switched.value.effort === "medium")
check("effort the model lacks refused", same(change(gemini, { modelId: "gemini-4-carbon", effort: "max" }), { ok: false, error: "invalid_model" }))
check("settings: effort checked against the model", !parse({ provider: "google", modelId: "gemini-3.8-flash", effort: "max", apiKey }).success)
check("settings: no effort reads null", parse({ provider: "google", modelId: "gemini-3.8-flash", apiKey }).data?.effort === null)

check("model no longer allowed is final model_not_found", (() => {
  const failure = runFailureOf(new RunModelNotAllowedError())
  return failure.reason === "model_not_found" && failure.final
})())

const pending = parsePendingStart(JSON.stringify({ kind: "prompt", prompt: "p", choice: { modelId: "m", effort: "high" } }))
check("home choice kept for the first run", pending?.kind === "prompt" && same(pending.choice, { modelId: "m", effort: "high" }))
const badPending = parsePendingStart(JSON.stringify({ kind: "prompt", prompt: "p", choice: { modelId: "m", effort: "huge" } }))
check("bad home choice dropped", badPending?.kind === "prompt" && badPending.choice === undefined)

check(
  "payload carries model and effort, never a key field",
  (() => {
    const payload = generateSpecPayloadSchema.safeParse({
      projectId: "p",
      roomId: "p",
      connectionId: "c",
      userId: "u",
      modelId: "claude-opus-5-5",
      effort: "high",
      chatHistory: [],
      nodes: [],
      edges: [],
      apiKey,
    })
    return payload.success && payload.data.effort === "high" && !("apiKey" in payload.data)
  })(),
)

const post = (body: unknown) =>
  new Request("https://ghost.example/api", { method: "POST", body: JSON.stringify(body) })

async function main() {
  const design = await parseDesignRequestInput(post({ prompt: "x", roomId: "r", modelId: "m", effort: "max" }))
  check("design input keeps model and effort", design.ok && same(design.value.choice, { modelId: "m", effort: "max" }))
  const badDesign = await parseDesignRequestInput(post({ prompt: "x", roomId: "r", effort: "extreme" }))
  check("design: bad effort is invalid_model", !badDesign.ok && badDesign.error === "invalid_model")
  const badSpec = await parseSpecRequestInput(post({ roomId: "r", chatHistory: [], nodes: [], edges: [], modelId: "a b" }))
  check("spec: bad model ID is invalid_model", !badSpec.ok && badSpec.error === "invalid_model")

  // Effort on the wire: what each provider receives.
  const realFetch = globalThis.fetch
  const wire: [AiProvider, string, AiEffort, string][] = [
    ["anthropic", "claude-sonnet-5-5", "max", '"output_config":{"effort":"max"}'],
    ["openai", "gpt-6.2-sol", "low", '"reasoning":{"effort":"low"'],
    ["google", "gemini-4-neon", "max", '"thinkingConfig":{"thinkingLevel":"xhigh"}'],
    ["openai-compatible", "vendor/a", "high", '"reasoning_effort":"high"'],
  ]
  try {
    for (const [provider, modelId, effort, expected] of wire) {
      let body = ""
      globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        body = String(init?.body)
        return new Response(JSON.stringify({ error: { message: "stub" } }), {
          status: 400,
          headers: { "content-type": "application/json" },
        })
      }) as typeof fetch
      const baseUrl = provider === "openai-compatible" ? "https://gateway.example.com/v1" : null
      await generateText({
        model: createLanguageModel({ provider, modelId, baseUrl, apiKey, effort }),
        prompt: "ping",
        maxRetries: 0,
      }).catch(() => {})
      check(`${provider} receives effort ${effort}`, body.includes(expected))
      check(`${provider} request body holds no key`, !body.includes(apiKey))
    }
    let plain = ""
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      plain = String(init?.body)
      return new Response("{}", { status: 400 })
    }) as typeof fetch
    await generateText({
      model: createLanguageModel({ provider: "anthropic", modelId: "claude-sonnet-5-5", baseUrl: null, apiKey }),
      prompt: "ping",
      maxRetries: 0,
    }).catch(() => {})
    check("no effort: no effort option sent", plain !== "" && !plain.includes("effort"))
  } finally {
    globalThis.fetch = realFetch
  }

  console.log(`${passes} checks passed${failures ? `, ${failures} failed` : ""}.`)
  if (failures) process.exit(1)
}

void main()
