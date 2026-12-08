import { generateText, jsonSchema, tool } from "ai"

import { createLanguageModel, type LanguageModelConnection } from "@/lib/ai-model"
import { AiProviderError } from "@/lib/ai-provider-errors"
import type { AiProviderFailure } from "@/lib/ai-providers"

/** Longest a connection test may take before it counts as unreachable. */
const TEST_TIMEOUT_MS = 30_000

/**
 * Tests a connection before it is saved (spec 45): one short request that
 * must call a tool, since the design agent works only through tool calls. A
 * model that answers in text, or a provider that refuses tools, is
 * `no_tool_calls`. Resolves with null when the connection works.
 */
export async function testAiConnection(
  connection: LanguageModelConnection,
): Promise<AiProviderFailure | null> {
  try {
    const result = await generateText({
      model: createLanguageModel(connection),
      instructions: "You are testing a connection. Call the `ping` tool once.",
      prompt: "Call ping with ok set to true.",
      tools: {
        ping: tool({
          description: "Confirms that the connection works.",
          inputSchema: jsonSchema<{ ok: boolean }>({
            type: "object",
            properties: { ok: { type: "boolean" } },
            required: ["ok"],
            additionalProperties: false,
          }),
          execute: async () => "pong",
        }),
      },
      // Not "required": some current models refuse forced tool use (the
      // SDK's capability tables mark them `forcedToolUse: false`), and the
      // design run does not force it either. The answer is checked instead.
      toolChoice: "auto",
      // Room for reasoning models to think before the call.
      maxOutputTokens: 1024,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(TEST_TIMEOUT_MS),
    })
    return result.toolCalls.some((call) => call.toolName === "ping") ? null : "no_tool_calls"
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return "unreachable"
    return AiProviderError.from(error).reason
  }
}
