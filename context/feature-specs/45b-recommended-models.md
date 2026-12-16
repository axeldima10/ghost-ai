Read `AGENTS.md`, `context/architecture-context.md` and `context/code-standards.md` before starting.

Help users pick a model that does the job well. Each provider shows one recommended model, marked "Recommended", and a new connection picks it by default. The choice stays the user's: every model in the list can still be picked.

## Implementation

1. Model list (`lib/ai-providers.ts`).
   - `AiModelOption` gets `recommended?: true`; at most one per provider
   - `recommendedModelOf(provider)`: the recommended model, or the first model when none is marked
   - check each choice against the provider's current docs when implementing; do not rely on memory
   - Anthropic: Claude Opus 5.5 (`claude-opus-5-5`), Anthropic's default model, strong on long structured work at $4 / $20 per million tokens. Claude Fable 5.2 stays in the list for users who want the most capable model, at twice the price and with longer runs
   - OpenAI and Google: each provider's current flagship for long, structured, tool-calling work, from their docs at implementation time
   - OpenAI-compatible: none (free-text model ID)

2. Defaults.
   - the settings dialog picks `recommendedModelOf(provider)` when a provider is chosen and there is no saved connection for it (today `models[0]`)
   - a saved connection keeps its model; nothing changes for existing users
   - the recommended model is listed first in each provider's list

3. UI.
   - a "Recommended" badge next to the existing "Tested" badge, in the model menu (`ai-model-menu.tsx`) and the settings dialog's model list, in the accent style (the "Tested" badge stays green)
   - one hint line under the model list: "Recommended: the best balance of quality and cost for system designs and specs."
   - messages `recommended` ("Recommended" / "Recommandé") and `recommendedHint` in `messages/en.json` and `fr.json`

4. Docs.
   - `progress-tracker.md`; `ui-context.md` (badge style)

## Scope Limits

- no automatic switching of a user's model, no notice to existing users
- no per-task recommendation (design vs spec vs build pack): one model per provider
- `tested` is unchanged: it still means "passed the design eval"

## Check When Done

- each of Anthropic, OpenAI and Google shows exactly one "Recommended" model, first in its list, in both the menu and the dialog
- a new connection picks the recommended model; an existing connection keeps its model
- the badge and hint read correctly in English and French
- `npm run build`, lint and `i18n:check` pass
