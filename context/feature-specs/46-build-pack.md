Read `AGENTS.md`, `context/redesign-roadmap.md` (Phase 2), `context/architecture-context.md` (AI Generation Model, Spec Generation, AI Connections) and specs 41, 45 and 45a before starting.

Turn a finished design into a build pack: the files a coding agent (Claude Code, Codex, Cursor…) needs to build the system step by step. The pack follows the layout this repository uses for itself: an `AGENTS.md` that says what to read and in what order, context files (overview, architecture, standards, workflow, progress) and numbered feature specs, one buildable unit each, in dependency order. It is written from the canvas, the AI chat, the latest technical spec and a short questionnaire. Version 1 is high-level design only: wherever a low-level detail is needed (fields, endpoints, message formats), the pack says "To define" with what must be decided, and never invents it (spec 48 will fill these).

## Implementation

1. Questionnaire (`lib/build-pack-input.ts`, Zod, shared by the route and the task).
   - at most 6 questions, all optional except the layout, each prefilled when the canvas or the last pack already answers it:
     - what the product is for, in one or two sentences (prefill: the project name and the first chat prompt)
     - who uses it and the expected scale (prefill: the canvas's "Assumed:" notes)
     - preferred stack: language and framework for the frontend and the backend, hosting (prefill: technologies on the canvas, such as PostgreSQL or Redis; free text otherwise)
     - what the first version must include and what can wait (free text)
     - constraints: budget, compliance, deadlines, existing systems (free text)
     - layout: **split** (`AGENTS.md` + `context/*.md` + `context/feature-specs/*.md`, like this repository; default) or **single** (`AGENTS.md` holding every context section + `feature-specs/*.md`)
   - each text answer ≤ 1 000 characters; the answers are stored with the pack (below) and prefill the next questionnaire of that project

2. Generation (`trigger/generate-build-pack.ts`, a `schemaTask` like `generate-spec`).
   - runs on the starter's own connection with the model and effort chosen in the menu (specs 45, 45a): the route accepts `modelId` / `effort`, checks them with `resolveRunConnection` and saves them as defaults; the payload carries `connectionId`, `userId`, `modelId`, `effort`, never the key
   - input: the canvas (through `describeCanvasForSpec`), the chat (`describeChatForSpec`), the latest technical spec of the project if there is one (read from Blob in the task), the answers, the locale
   - two steps, so long packs stay within limits:
     - plan: one structured call (AI SDK structured output, Zod schema) returns the feature list in build order, each `{ number, slug, title, goal, dependsOn[], components[] }` (components = canvas node IDs it builds), between 4 and 20 features; the first ones are always project setup, then data and auth foundations, then features by flow; checked with code: numbers in order, every dependency earlier, every canvas component covered by at least one feature (uncovered ones are listed in the overview's "Not covered yet")
     - write: one call per file (context files, then each feature spec), each given the plan, the inputs and the files already written for consistency; same structure as this repository's specs: a "Read … before starting" line, a one-paragraph goal, "Implementation" (numbered steps), "Scope Limits", "Check When Done"
   - the rules every file follows (in the instructions): no invented requirements; numbers the user did not give are marked "Assumed:"; any low-level detail not on the canvas is "To define: …" (one line saying what to decide); technology names stay as they are; written in the starter's language (spec 33), file names and code identifiers in English
   - `progress-tracker.md` lists every feature as not started, plus the "To define" items gathered as open questions
   - `maxDuration` 600 for this task (a pack is about 10–25 model calls); progress in run metadata like spec runs: `status`, `code` (`buildPackPlanning`, `buildPackWriting` with `{ done, total }`, `buildPackSaving`, `buildPackReady`, failures from spec 45), worded per language by the client
   - failures: the spec 45 reasons; a file the model leaves empty is retried once, then the run fails (`buildPackFailed`); nothing is saved from a failed run

3. Storage.
   - Prisma `BuildPack` (`id`, `projectId`, `layout` `split` | `single`, `answers` JSON (the questionnaire, ≤ 6 000 characters), `fileCount`, `filePath` = blob URL of the zip, `createdAt`); migration
   - the pack is one private zip in Vercel Blob at `build-packs/{projectId}/{packId}.zip` (files at their paths inside it), built in the task with `fflate` (pinned exactly); saved last, as one record, with the same "delete the blob only when no record was written" rule as specs (spec 28)
   - no file content in Prisma

4. API.
   - `POST /api/ai/build-pack` `{ roomId, answers, locale, modelId?, effort? }` (owner or collaborator, else 404; 409 `ai_not_connected`; 400 `invalid_model`) → `202 { runId }`; `POST /api/ai/build-pack/token` like the spec token route
   - `GET /api/projects/[projectId]/build-packs` → metadata list, newest first (`{ id, layout, fileCount, createdAt }`); `GET …/build-packs/[packId]/download` streams the zip (`{project-slug}-build-pack-{yyyy-mm-dd}.zip`, `Cache-Control: private, no-store`); `GET …/build-packs/[packId]/files?path=…` returns one Markdown file from the zip for the preview; same access and 401 / 404 rules as the spec routes; blob URLs never reach the client
   - `GET …/build-packs/latest-answers` → the last pack's answers for prefilling (or null)

5. UI.
   - the AI sidebar's Specs tab becomes **Docs** with two sections, "Technical specs" (unchanged) and "Build packs"; "Generate build pack" opens the questionnaire (glass `EditorDialog`, one screen, scrolls inside like AI settings), with the model menu next to its Generate button
   - while running: the status line ("Planning the features…", "Writing 4 of 12…"); a toast "Build pack ready — Open" when done, like specs
   - each pack in the list: date, layout, file count, Download (.zip) and Preview; the preview shows the file tree on the left and the selected file rendered on the right (the existing Markdown renderer), "To define" lines highlighted
   - the command palette gets "Generate build pack"; without a connection, "Connect your AI" as in spec 45
   - all text in `messages/en.json` and `fr.json`

6. Docs.
   - `architecture-context.md`: build pack generation, storage, routes
   - `project-overview.md`: build packs in the core flow (after the spec)

## Scope Limits

- high-level design only; no data model fields, API contracts or sequence diagrams beyond what the canvas says (spec 48)
- no code generation, no repository creation, no push to GitHub
- no editing of the pack in the app; regenerating makes a new pack (older ones stay listed)
- one layout per pack; no other agent formats (`.cursorrules`, `CLAUDE.md` variants) in v1
- a pack is built from one project's canvas; no merging of projects

## Check When Done

- a pack generated from the "URL shortener" starter template has a valid split layout: `AGENTS.md`, the five context files, 4–20 numbered feature specs whose dependencies all point to earlier specs, and every canvas component covered (or listed as not covered)
- the same in the single layout, and in French (prose in French, file names in English)
- a canvas without an LLD produces "To define" lines rather than invented fields or endpoints; numbers the user did not give are marked "Assumed:"
- the questionnaire is prefilled from the canvas, then from the last pack's answers
- the zip downloads, its files match the preview, and a collaborator can list, preview and download it; a non-member gets 404
- a failed run saves nothing; the key never appears in the payload, logs, metadata or the zip
- `npm run build`, lint, `i18n:check`, `ai:check` and a new offline check (`npm run pack:check`: plan validation, zip round-trip, layout file lists, input limits) pass; Trigger.dev and Prisma versions unchanged except the new migration
