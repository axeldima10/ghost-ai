import { AbortTaskRunError } from "@trigger.dev/sdk"

import { AiKeyConfigError, AiKeyDecryptError } from "@/lib/ai-key-crypto"
import { AiProviderError, isAiProviderCallError } from "@/lib/ai-provider-errors"
import type { AiProviderFailure } from "@/lib/ai-providers"
import type { AiStatusCode } from "@/types/tasks"

import { AiNotConnectedError, RunModelNotAllowedError } from "./run-model"

// How a failed AI run is reported (spec 45). Provider messages can quote
// part of the key, so a run never logs, stores or rethrows them: it reports
// a reason code (worded per language by each client) and throws an error
// that holds only that code.

/** A failure's status: a message code and its English fallback text. */
export interface RunFailureStatus {
  code: AiStatusCode
  text: string
}

/** What a failed run may log and throw. */
export interface RunFailure {
  /** `ai_not_connected`, `not_configured`, a provider failure or `other`. */
  reason: AiProviderFailure | "ai_not_connected" | "not_configured" | "other"
  /** The provider's HTTP status, when it answered. */
  httpStatus?: number
  /** Retrying cannot help (no connection, key refused, no credits, model gone). */
  final: boolean
  /** The error to throw: no provider text, and no retry when `final`. */
  error: Error
}

const PROVIDER_STATUS: Record<AiProviderFailure, RunFailureStatus> = {
  invalid_key: {
    code: "aiKeyRejected",
    text: "Your AI provider refused the API key. Check it in AI settings.",
  },
  no_credits: {
    code: "aiNoCredits",
    text: "Your AI provider account has no credits or quota left.",
  },
  rate_limited: {
    code: "rateLimited",
    text: "Ghost AI hit the AI model's rate limit. Try again in a minute.",
  },
  model_not_found: {
    code: "aiModelNotFound",
    text: "Your AI provider doesn't offer this model to your account. Pick another model.",
  },
  no_tool_calls: {
    code: "aiNoToolCalls",
    text: "This model can't call tools, which Ghost AI needs. Pick another model.",
  },
  unreachable: {
    code: "aiUnreachable",
    text: "Ghost AI couldn't reach your AI provider.",
  },
  provider_error: {
    code: "aiProviderError",
    text: "Your AI provider returned an error. Try again later.",
  },
}

const FINAL_PROVIDER_FAILURES: ReadonlySet<AiProviderFailure> = new Set([
  "invalid_key",
  "no_credits",
  "model_not_found",
  "no_tool_calls",
])

/** Classifies a run's error without keeping any provider text. */
export function runFailureOf(error: unknown): RunFailure {
  if (error instanceof AiNotConnectedError) {
    return { reason: "ai_not_connected", final: true, error: new AbortTaskRunError(error.message) }
  }
  if (error instanceof RunModelNotAllowedError) {
    return { reason: "model_not_found", final: true, error: new AbortTaskRunError(error.message) }
  }
  if (error instanceof AiKeyConfigError || error instanceof AiKeyDecryptError) {
    return {
      reason: "not_configured",
      final: true,
      error: new AbortTaskRunError("The AI key could not be decrypted"),
    }
  }
  if (isAiProviderCallError(error)) {
    const provider = AiProviderError.from(error)
    const final = FINAL_PROVIDER_FAILURES.has(provider.reason)
    return {
      reason: provider.reason,
      httpStatus: provider.status,
      final,
      error: final ? new AbortTaskRunError(provider.message) : provider,
    }
  }
  // Not a provider error (canvas, storage, Liveblocks): our own message, safe to keep.
  return {
    reason: "other",
    final: false,
    error: error instanceof Error ? error : new Error(String(error)),
  }
}

/**
 * The status shown for a failure, or null to use the task's own (for
 * `other` failures, which are not about the AI connection).
 */
export function runFailureStatus(
  failure: RunFailure,
  notConfigured: RunFailureStatus,
): RunFailureStatus | null {
  switch (failure.reason) {
    case "ai_not_connected":
      return {
        code: "aiNotConnected",
        text: "Connect your AI provider in AI settings to run Ghost AI.",
      }
    case "not_configured":
      return notConfigured
    case "other":
      return null
    default:
      return PROVIDER_STATUS[failure.reason]
  }
}
