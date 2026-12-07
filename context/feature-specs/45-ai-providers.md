Read `AGENTS.md`, `context/architecture-context.md` and `context/code-standards.md` before starting.

Let each user connect their own AI provider and API key. Ghost AI no longer pays for AI: a user without a connected key cannot run the AI. A run uses the key of the person who starts it.

## Implementation

1. Providers and models (`lib/ai-providers.ts`).
   - providers: Anthropic, OpenAI, Google, and "OpenAI-compatible" (an HTTPS base URL plus a key: covers gateways such as RodiumAI, OpenRouter, Groq)
   - one curated model list per provider, each model marked `tested` (passed the design eval) or not; OpenAI-compatible takes a free-text model ID
   - check every model ID against the provider's current docs when implementing; do not rely on memory
   - packages: add `@ai-sdk/openai` and `@ai-sdk/openai-compatible`, pinned exactly like the others

2. Storage.
   - Prisma model `AiConnection`: one per user (`userId` unique, Clerk ID), `provider`, `modelId`, `baseUrl` (OpenAI-compatible only), `encryptedKey`, `keyHint` (last 4 characters), `verifiedAt`, timestamps; migration
   - the key is encrypted with AES-256-GCM (`lib/ai-key-crypto.ts`, Node `crypto`, random IV, auth tag, a version prefix for future key rotation) using `AI_KEYS_ENCRYPTION_KEY` (32 bytes, base64), set in `.env.local`, in Vercel and in the Trigger.dev dashboard; add it to `.env.example`
   - the key cannot be hashed like a password: we must send it to the provider on each run

3. API (`/api/ai/connection`, signed-in user, own connection only).
   - `GET`: provider, model, base URL, key hint, verified date; never the key
   - `PUT`: validates the input, **tests the connection first** (one short request that must make a tool call, so a model that cannot call tools is refused with a clear reason), then saves; returns the same shape as `GET`
   - `DELETE`: removes the connection
   - errors as reasons the UI can word: invalid key, no credits or quota, model not found, model cannot call tools, base URL unreachable, provider error

4. Runs.
   - `/api/ai/design` and `/api/ai/spec` answer `409 { error: "ai_not_connected" }` when the caller has no connection
   - the Trigger.dev payload carries the connection ID and the user ID, never the key (payloads are stored and visible in the Trigger.dev dashboard); the task loads the connection, checks it belongs to that user, decrypts the key in memory and builds the model (`lib/ai-model.ts` becomes `createLanguageModel(connection)`)
   - the key is never logged, never put in metadata, run output or error messages
   - provider errors during a run (key refused, quota, credits, model gone) end the run with a reason shown in the chat and the status line, worded per language
   - the eval script keeps using environment keys (`--provider`, `--model` options)

5. UI.
   - "AI settings" dialog (glass `EditorDialog`), opened from the user menu, the AI sidebar and the command palette: provider (segmented), model (select with a "Tested" badge; free text for OpenAI-compatible), base URL (OpenAI-compatible), API key (password field, paste-friendly), "Test and save", then "Connected · {model} · …{hint}", Replace key, Remove
   - one line on where to get a key, with a link to each provider's key page; one line that the key is encrypted and only used for the user's own runs
   - without a connection: the AI sidebar shows a "Connect your AI" card instead of the composer and the Generate button; the home prompt and the palette's Ask open the dialog first, then continue with the prompt once connected
   - all text in `messages/en.json` and `fr.json`

6. Docs.
   - `architecture-context.md`: bring-your-own-key model, key storage and the "key never in payloads, logs or responses" invariant
   - `project-overview.md`: users connect their own AI provider

## Scope Limits

- one connection per user; no per-project keys, no key shared with collaborators
- no free allowance, usage metering, billing or spending limits
- no local models (Ollama): the runs happen on Trigger.dev's servers, which cannot reach a user's computer

## Check When Done

- a user without a connection cannot start a design or a spec run, and is guided to connect
- a valid key for at least one provider is saved, tested, and a design run and a spec run use it
- an invalid key, an unknown model and a model without tool calls are refused with clear reasons in both languages
- the key never appears in an API response, a Trigger.dev payload, a log or the browser after saving (checked by inspecting them)
- encryption round-trips and a tampered ciphertext is rejected (scripted check)
- a collaborator's run uses the collaborator's key, not the owner's
- `npm run build`, lint and `i18n:check` pass; Trigger.dev and Prisma versions unchanged except the new migration
