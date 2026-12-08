import type { LanguageModel } from "ai"

import { decryptAiKey } from "@/lib/ai-key-crypto"
import { createLanguageModel } from "@/lib/ai-model"
import {
  isAiEffort,
  isAiProvider,
  resolveRunChoice,
  type AiEffort,
} from "@/lib/ai-providers"

import { getTaskPrisma } from "../spec/prisma"

/**
 * The run's starter has no usable connection any more (removed after the run
 * was started, or the ID does not belong to them).
 */
export class AiNotConnectedError extends Error {
  constructor() {
    super("The user who started this run has no AI connection")
    this.name = "AiNotConnectedError"
  }
}

/**
 * The model or effort in the payload is no longer allowed for the
 * connection (the provider changed or the saved ID was removed since the run
 * was started). Reported like a model the provider does not offer.
 */
export class RunModelNotAllowedError extends Error {
  constructor() {
    super("The run's model or effort is not allowed for this AI connection")
    this.name = "RunModelNotAllowedError"
  }
}

/**
 * Who started a run, with which connection, model and effort: what the
 * payload carries (spec 45, 45a). Runs started before 45a have no model or
 * effort: the connection's defaults then.
 */
export interface RunConnectionRef {
  connectionId: string
  userId: string
  modelId?: string
  effort?: AiEffort | null
}

/** What the logs may say about the model in use (no key, no hint). */
export interface RunModelInfo {
  provider: string
  modelId: string
  /** Null for a model without effort. */
  effort: AiEffort | null
}

/**
 * Builds the model for a run from the starter's own connection: loads it,
 * checks it belongs to that user, decrypts the key in memory. The key is
 * never returned, logged or stored; it lives only inside the model's
 * provider for this run.
 */
export async function loadRunModel({
  connectionId,
  userId,
  modelId,
  effort,
}: RunConnectionRef): Promise<{ model: LanguageModel; info: RunModelInfo }> {
  const row = await getTaskPrisma().aiConnection.findUnique({ where: { id: connectionId } })
  if (!row || row.userId !== userId || !isAiProvider(row.provider)) {
    throw new AiNotConnectedError()
  }
  // Checked again here: the connection may have changed since the route did.
  const choice = resolveRunChoice(
    {
      provider: row.provider,
      modelId: row.modelId,
      models: row.models,
      effort: isAiEffort(row.effort) ? row.effort : null,
    },
    { modelId, effort: effort ?? undefined },
  )
  if (!choice) throw new RunModelNotAllowedError()
  const model = createLanguageModel({
    provider: row.provider,
    modelId: choice.modelId,
    baseUrl: row.baseUrl,
    apiKey: decryptAiKey(row.encryptedKey),
    effort: choice.effort,
  })
  return {
    model,
    info: { provider: row.provider, modelId: choice.modelId, effort: choice.effort },
  }
}
