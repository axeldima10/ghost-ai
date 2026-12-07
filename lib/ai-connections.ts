import "server-only"

import { aiKeyHint, decryptAiKey, encryptAiKey } from "@/lib/ai-key-crypto"
import type { LanguageModelConnection } from "@/lib/ai-model"
import {
  AI_NOT_CONNECTED,
  INVALID_MODEL,
  isAiEffort,
  isAiProvider,
  resolveRunChoice,
  type AiConnectionModels,
  type AiConnectionView,
  type AiRunChoice,
  type AiRunChoiceRequest,
} from "@/lib/ai-providers"
import { prisma } from "@/lib/prisma"

// A user's AI connection (spec 45), for the API. One per user; only its owner
// reads or changes it. Views never carry the key or its ciphertext.

const VIEW_FIELDS = {
  provider: true,
  modelId: true,
  models: true,
  effort: true,
  baseUrl: true,
  keyHint: true,
  verifiedAt: true,
} as const

interface ModelsRow {
  provider: string
  modelId: string
  models: string[]
  effort: string | null
}

/** The models part of a row; null for a provider this version does not know. */
function toModels(row: ModelsRow): AiConnectionModels | null {
  if (!isAiProvider(row.provider)) return null
  return {
    provider: row.provider,
    modelId: row.modelId,
    models: row.provider === "openai-compatible" ? row.models : [],
    // An unknown stored effort reads as "none chosen" (Medium where offered).
    effort: isAiEffort(row.effort) ? row.effort : null,
  }
}

function toView(
  row: ModelsRow & { baseUrl: string | null; keyHint: string; verifiedAt: Date },
): AiConnectionView | null {
  const models = toModels(row)
  if (!models) return null
  return {
    ...models,
    baseUrl: row.baseUrl,
    keyHint: row.keyHint,
    verifiedAt: row.verifiedAt.toISOString(),
  }
}

/** The user's connection as shown to them, or null. */
export async function getAiConnectionView(userId: string): Promise<AiConnectionView | null> {
  const row = await prisma.aiConnection.findUnique({ where: { userId }, select: VIEW_FIELDS })
  return row ? toView(row) : null
}

/**
 * What the design and spec routes need (spec 45a): the connection's ID for
 * the payload and its models and defaults to check the run's choice
 * against; null without a usable connection.
 */
export async function findRunConnection(
  userId: string,
): Promise<{ id: string; models: AiConnectionModels } | null> {
  const row = await prisma.aiConnection.findUnique({
    where: { userId },
    select: { id: true, provider: true, modelId: true, models: true, effort: true },
  })
  const models = row ? toModels(row) : null
  return row && models ? { id: row.id, models } : null
}

/**
 * Makes a run's model and effort the connection's defaults (spec 45a: the
 * last choice used). No test call: the run reports a model that fails.
 */
export async function saveRunDefaults(connectionId: string, choice: AiRunChoice): Promise<void> {
  await prisma.aiConnection.update({
    where: { id: connectionId },
    data: { modelId: choice.modelId, effort: choice.effort },
    select: { id: true },
  })
}

/** The user's connection's models and defaults, or null (for `PATCH`). */
export async function getAiConnectionModels(userId: string): Promise<AiConnectionModels | null> {
  const row = await prisma.aiConnection.findUnique({
    where: { userId },
    select: { provider: true, modelId: true, models: true, effort: true },
  })
  return row ? toModels(row) : null
}

/** Stores new defaults and saved model IDs (already checked), without a test. */
export async function updateAiConnectionModels(
  userId: string,
  models: AiConnectionModels,
): Promise<AiConnectionView> {
  const row = await prisma.aiConnection.update({
    where: { userId },
    data: { modelId: models.modelId, models: [...models.models], effort: models.effort },
    select: VIEW_FIELDS,
  })
  const view = toView(row)
  if (!view) throw new Error("Updated an AI connection with an unknown provider")
  return view
}

/** A stored connection with its key decrypted, plus its models (server memory only). */
export interface StoredAiConnection extends LanguageModelConnection {
  models: string[]
}

/**
 * The user's stored connection with its key decrypted, to re-test it with a
 * new model; null when there is none. Server memory only.
 */
export async function loadAiConnectionWithKey(userId: string): Promise<StoredAiConnection | null> {
  const row = await prisma.aiConnection.findUnique({ where: { userId } })
  if (!row || !isAiProvider(row.provider)) return null
  return {
    provider: row.provider,
    modelId: row.modelId,
    models: row.models,
    baseUrl: row.baseUrl,
    apiKey: decryptAiKey(row.encryptedKey),
  }
}

/**
 * Saves a connection that just passed the test (replacing the user's
 * previous one), with its default effort and, for OpenAI-compatible, the
 * saved model IDs.
 */
export async function saveAiConnection(
  userId: string,
  connection: LanguageModelConnection & Pick<AiConnectionModels, "models" | "effort">,
): Promise<AiConnectionView> {
  const data = {
    provider: connection.provider,
    modelId: connection.modelId,
    models: [...connection.models],
    effort: connection.effort,
    baseUrl: connection.baseUrl,
    encryptedKey: encryptAiKey(connection.apiKey),
    keyHint: aiKeyHint(connection.apiKey),
    verifiedAt: new Date(),
  }
  const row = await prisma.aiConnection.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: VIEW_FIELDS,
  })
  const view = toView(row)
  if (!view) throw new Error("Saved an AI connection with an unknown provider")
  return view
}

export async function deleteAiConnection(userId: string): Promise<void> {
  await prisma.aiConnection.deleteMany({ where: { userId } })
}

/** The connection and choice a run starts with, or why it cannot start. */
export type RunConnection =
  | { ok: true; connectionId: string; choice: AiRunChoice }
  | { ok: false; error: typeof AI_NOT_CONNECTED | typeof INVALID_MODEL }

/**
 * For `POST /api/ai/design` and `/api/ai/spec` (spec 45a): the caller's
 * connection and the run's model and effort, checked against it (missing
 * values fall back to the connection's defaults).
 */
export async function resolveRunConnection(
  userId: string,
  requested: AiRunChoiceRequest,
): Promise<RunConnection> {
  const connection = await findRunConnection(userId)
  if (!connection) return { ok: false, error: AI_NOT_CONNECTED }
  const choice = resolveRunChoice(connection.models, requested)
  if (!choice) return { ok: false, error: INVALID_MODEL }
  return { ok: true, connectionId: connection.id, choice }
}

/**
 * After the run started: its choice becomes the connection's defaults. A
 * failure only loses the default, never the run, so it is logged and
 * swallowed.
 */
export async function rememberRunChoice(connectionId: string, choice: AiRunChoice): Promise<void> {
  try {
    await saveRunDefaults(connectionId, choice)
  } catch (error) {
    console.error("Saving the run's model as the default failed", {
      error: error instanceof Error ? error.name : "unknown",
    })
  }
}
