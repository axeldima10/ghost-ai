import { APICallError, RetryError } from "ai"

import type { AiProviderFailure } from "@/lib/ai-providers"

// Turns provider errors into reasons the UI can word (spec 45). Shared by
// the connection test and the Trigger.dev tasks. Provider messages are only
// matched here, never passed on: some quote part of the key ("Incorrect API
// key provided: sk-…"), so neither a message nor a response body may reach a
// log, a run's metadata or output, or an API response.

const CREDITS = /credit|billing|quota|insufficient|payment|balance|exceeded your current/i
const AUTH = /api[ _-]?key|unauthori[sz]ed|authenticat|permission|invalid[ _-]?(x-)?api|incorrect api/i
const MODEL = /model|not[ _-]?found|does not exist|unknown/i
const TOOLS = /tool|function[ _-]?call/i

/** The `APICallError` behind an error, unwrapping the SDK's retry wrapper. */
function apiCallErrorOf(error: unknown): APICallError | null {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  return APICallError.isInstance(cause) ? cause : null
}

/** Status code and the text to match (message and body; matched, never shown). */
function details(error: APICallError): { status: number | undefined; text: string } {
  return {
    status: error.statusCode,
    text: `${error.message} ${error.responseBody ?? ""}`,
  }
}

/**
 * Whether an error came from calling the provider (an HTTP answer or a
 * failed connection), as opposed to our own code.
 */
export function isAiProviderCallError(error: unknown): boolean {
  if (error instanceof AiProviderError) return true
  if (apiCallErrorOf(error)) return true
  return error instanceof TypeError && /fetch/i.test(error.message)
}

/** Why a provider call failed. */
export function classifyAiProviderError(error: unknown): AiProviderFailure {
  const apiError = apiCallErrorOf(error)
  if (!apiError) {
    // `fetch` itself failed (DNS, TLS, refused connection) outside the SDK's wrapper.
    if (error instanceof TypeError && /fetch/i.test(error.message)) return "unreachable"
    return "provider_error"
  }
  const { status, text } = details(apiError)
  if (status === undefined) return "unreachable"
  if (status === 402) return "no_credits"
  if (status === 429) return CREDITS.test(text) ? "no_credits" : "rate_limited"
  if (status === 401) return "invalid_key"
  if (status === 403) return CREDITS.test(text) ? "no_credits" : "invalid_key"
  if (status === 404) return "model_not_found"
  if (status === 400 || status === 422) {
    // Google answers a bad key with 400 "API key not valid"; Anthropic a
    // low balance with 400 "credit balance is too low".
    if (CREDITS.test(text)) return "no_credits"
    if (AUTH.test(text)) return "invalid_key"
    if (TOOLS.test(text)) return "no_tool_calls"
    if (MODEL.test(text)) return "model_not_found"
  }
  return "provider_error"
}

/**
 * A failure safe to log and to throw from a task: the reason and the HTTP
 * status only.
 */
export class AiProviderError extends Error {
  constructor(
    readonly reason: AiProviderFailure,
    readonly status?: number,
  ) {
    super(`AI provider call failed: ${reason}${status ? ` (HTTP ${status})` : ""}`)
    this.name = "AiProviderError"
  }

  static from(error: unknown): AiProviderError {
    if (error instanceof AiProviderError) return error
    return new AiProviderError(classifyAiProviderError(error), apiCallErrorOf(error)?.statusCode)
  }
}
