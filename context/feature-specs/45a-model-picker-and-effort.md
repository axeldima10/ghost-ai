Read `AGENTS.md`, `context/architecture-context.md`, `context/code-standards.md` and `context/feature-specs/45-ai-providers.md` before starting.

Let users switch models and reasoning effort per prompt, like Claude's model menu, with the key they already connected. Make the "connect your AI" step visible on the home page before the user writes a prompt.

A provider key belongs to the account, not to one model: one Google key works for every Gemini model, one Anthropic key for every Claude model, one OpenRouter or RodiumAI key for every model the gateway offers. So switching models never asks for the key again.

## Implementation

1. Models per connection (`lib/ai-providers.ts`, `AiConnection`).
   - Anthropic, OpenAI, Google: every curated model of the provider can be picked; no change to the curated lists
   - OpenAI-compatible: the connection keeps a list of saved model IDs (`models`, at most 20, each one checked like `modelId` today); the user adds one by typing its ID in the menu and removes it from AI settings
   - the connection keeps `modelId` as the default model and adds `effort` (nullable) as the default effort
   - migration: add `models` (string array, filled with the current `modelId` for existing OpenAI-compatible rows) and `effort`

2. Effort.
   - levels shown to the user: Low, Medium, High (and Max where the model supports it); stored as `low | medium | high | max`
   - mapped per provider in `lib/ai-model.ts` (AI SDK provider options): Anthropic `effort`, OpenAI `reasoningEffort`, Google `thinkingLevel`, OpenAI-compatible `reasoningEffort` (passed on by the gateway; some models ignore it)
   - each curated model lists the levels it accepts (take them from the installed `@ai-sdk/*` model metadata and the provider docs, not from memory); models without reasoning have no effort and the menu hides it
   - OpenAI-compatible models: Low, Medium, High offered, marked "if the model supports it"
   - default: Medium for designs and specs

3. Choice per run.
   - `/api/ai/design` and `/api/ai/spec` accept optional `modelId` and `effort`; the server checks them against the caller's connection (a curated model of the provider, or one of the saved OpenAI-compatible IDs; an effort the model accepts) and answers `400 { error: "invalid_model" }` otherwise; missing values fall back to the connection's defaults
   - the Trigger.dev payload carries `modelId` and `effort` with the connection ID (never the key); the task builds the model from them
   - the last model and effort used become the connection's defaults (saved by the route, no test call)
   - no test call when switching: a model that fails during a run (cannot call tools, not offered to the account) ends the run with the reasons from spec 45 and the message suggests picking another model

4. UI.
   - a model menu under the AI sidebar composer and in the specs panel next to Generate: shows "{model} · {effort}", opens a list of the provider's models (with the "Tested" badge) and the effort levels for the chosen model; for OpenAI-compatible, the saved IDs plus an "Add a model ID" field
   - keyboard: the menu is reachable by Tab, arrow keys move, Enter picks, Escape closes; the composer keeps focus after a pick
   - AI settings: the model field becomes "Default model"; OpenAI-compatible shows the saved model list with remove buttons; add "Default effort"
   - collaborators each see and use their own connection and choice
   - all text in `messages/en.json` and `fr.json`

5. Home page: connection visible before the prompt.
   - while the connection state loads, the prompt box shows nothing extra (no flash)
   - without a connection: the prompt box footer shows "Connect your AI to start · Connect" (opens AI settings), the submit button reads "Connect and create", and the hint line says the prompt is kept; submitting still opens AI settings first and then continues, as in spec 45
   - with a connection: the footer shows the same model menu as the sidebar ("{model} · {effort}"), so the user sees and can change what will run before creating the project; the choice is sent with the first design run
   - the user menu's "AI settings" item shows a small dot while not connected

6. Docs.
   - `architecture-context.md`: per-run model and effort, saved OpenAI-compatible model IDs, payload fields
   - `project-overview.md`: users pick model and effort per prompt

## Scope Limits

- one connection (one provider and key) per user, as in spec 45; switching providers still goes through AI settings
- no fetching of a gateway's full model catalogue; users type the IDs they want
- no cost estimate or token counter per run
- no per-project default model

## Check When Done

- with one Google key, a design run on two different Gemini models and two effort levels each uses the chosen model and effort (checked in the run's logs: model ID and effort only)
- with an OpenAI-compatible connection, two saved model IDs can be switched without pasting the key again
- a model or effort not allowed for the connection is refused with `invalid_model`
- a signed-in user without a connection sees on the home page that they need to connect, before typing anything; with a connection they see the model that will run
- the menu works with the keyboard and a screen reader names the current model and effort
- the key still never appears in a response, payload, log or the browser
- `npm run build`, lint, `i18n:check` and `ai:check` (extended with the model and effort checks) pass
