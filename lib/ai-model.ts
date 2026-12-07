import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogle } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import {
  defaultSettingsMiddleware,
  wrapLanguageModel,
  type JSONValue,
  type LanguageModel,
} from "ai"

import type { AiEffort, AiProvider } from "@/lib/ai-providers"

// The one place AI models are built (spec 45: bring your own key). Runs use
// the key of the person who started them: the Trigger.dev tasks load that
// user's `AiConnection`, decrypt its key in memory and call
// `createLanguageModel` with the model and effort chosen for the run (spec
// 45a). The API's connection test and the eval script build their models
// here too. The key is passed in, never read from the environment, and never
// logged.

/** What a model needs to be built: a connection with its decrypted key. */
export interface LanguageModelConnection {
  provider: AiProvider
  modelId: string
  /** OpenAI-compatible only: the HTTPS base URL (`…/v1`). */
  baseUrl: string | null
  apiKey: string
  /** Reasoning effort for every call (spec 45a); null or absent for the provider's default. */
  effort?: AiEffort | null
}

/** The `providerOptions` key `createOpenAICompatible` reads (its `name`, camel-cased). */
const COMPATIBLE_OPTIONS_KEY = "openaiCompatible"

/** Provider options: per provider key, JSON settings. */
export type ProviderOptions = Record<string, Record<string, JSONValue>>

/**
 * The AI SDK provider options that set `effort` (spec 45a): Anthropic
 * `effort`, OpenAI `reasoningEffort`, Google `thinkingConfig.thinkingLevel`
 * (Max is Google's `xhigh`), OpenAI-compatible `reasoningEffort` (sent as
 * `reasoning_effort`; the gateway passes it on and some models ignore it).
 * Which levels a model accepts is checked before (`aiModelEfforts`).
 */
export function effortOptions(provider: AiProvider, effort: AiEffort): ProviderOptions {
  switch (provider) {
    case "anthropic":
      return { anthropic: { effort } }
    case "openai":
      return { openai: { reasoningEffort: effort } }
    case "google":
      return { google: { thinkingConfig: { thinkingLevel: effort === "max" ? "xhigh" : effort } } }
    case "openai-compatible":
      return { [COMPATIBLE_OPTIONS_KEY]: { reasoningEffort: effort } }
  }
}

function baseModel({ provider, modelId, baseUrl, apiKey }: LanguageModelConnection) {
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey })(modelId)
    case "openai":
      return createOpenAI({ apiKey })(modelId)
    case "google":
      return createGoogle({ apiKey })(modelId)
    case "openai-compatible":
      if (!baseUrl) throw new Error("An OpenAI-compatible connection needs a base URL")
      return createOpenAICompatible({ name: "openai-compatible", baseURL: baseUrl, apiKey })(
        modelId,
      )
  }
}

/**
 * The connection's model; with an effort, every call made with it carries
 * the provider's effort option (so `runDesign` and the spec task need no
 * provider-specific settings).
 */
export function createLanguageModel(connection: LanguageModelConnection): LanguageModel {
  const model = baseModel(connection)
  if (!connection.effort) return model
  return wrapLanguageModel({
    model,
    middleware: defaultSettingsMiddleware({
      settings: { providerOptions: effortOptions(connection.provider, connection.effort) },
    }),
  })
}
