# Architecture Context

## Stack

| Layer            | Technology              | Role                                                           |
| ---------------- | ----------------------- | -------------------------------------------------------------- |
| Framework        | Next.js 16 + TypeScript | Full-stack app with server/client boundaries                   |
| UI               | Tailwind + shadcn/ui    | Component composition and styling                              |
| Auth             | Clerk                   | User identity and route protection                             |
| Database         | Prisma + PostgreSQL     | Relational metadata: projects, collaborators, specs, task runs |
| Canvas           | Liveblocks + React Flow | Real-time collaborative canvas, presence, and cursors          |
| Background tasks | Trigger.dev             | Durable AI generation workflows                                |
| Artifact storage | Vercel Blob             | Canvas snapshots and generated Markdown specs                  |
| AI model         | Gemini via AI SDK       | `ai` + `@ai-sdk/google`; model ID in `lib/ai-model.ts`         |

## System Boundaries

- `app/api` — Authenticated request handlers: input validation, ownership checks, task triggering, and persistence.
- `trigger` — Long-running background jobs: AI design generation and spec generation.
- `lib` — Shared infrastructure: Prisma client, access control helpers, and utilities.
- `components` — UI composition: canvas surfaces, sidebars, dialogs, and interactive elements.
- `prisma` — Database schema and generated client output.
- `data` — Legacy local directory. Not used for new artifacts.

## Storage Model

- **Database**: metadata, ownership, relationships, and task run records.
- **Vercel Blob**: generated artifacts — canvas snapshots at `canvas/{projectId}.json` and specs at `specs/{projectId}/{specId}.md`.
- Project records, spec records, and task run records belong in PostgreSQL.
- Canvas content and Markdown output are stored in and retrieved from Vercel Blob.
- The blob URL is stored in the database (`canvasJsonPath`, `filePath`) as the reference to the artifact.

## Auth and Collaboration Model

- Every project has a single owner (Clerk user ID).
- Projects can include additional collaborators.
- Only authenticated users can access protected routes.
- Only the owner or a collaborator can mutate project resources.
- Liveblocks room tokens are issued only after verifying project membership.

## Starter System Designs

- Prebuilt templates are static canvas snapshots stored in the codebase.
- Templates are loaded into the active Liveblocks room when a user imports one.
- Import can occur on canvas creation or from within the editor at any time.
- Template data follows the same node/edge schema as user-created canvas content.
- Templates do not require a separate database record; they are resolved by template ID at import time.

## AI Generation Model

### Design Generation

- Input: user prompt, project context, and current canvas state.
- Execution: durable background task via Trigger.dev.
- Output: structured node and edge updates written into the shared Liveblocks room.
- Canvas edits: the model calls tools (`trigger/design/canvas-tools.ts`: add, move, resize, update and delete nodes; add and delete edges), one at a time. Each tool validates its input against the canvas schema (shapes, palette color names, sizes), applies the layout rules in `lib/canvas-layout.ts` (grid of 240×160 cells, centers snapped to 20, sizes clamped to 60×40..480×320, 40px gap, overlapping nodes moved to the nearest free cell), and writes with `mutateFlow` from `@liveblocks/react-flow/node` on the default `flow` storage key, the same storage `useLiveblocksFlow` uses.
- AI presence: the agent joins the room through `Liveblocks.setPresence` as user `ghost-ai-agent` ("Ghost AI", AI accent color; `lib/ai-agent.ts`) with the normal Presence shape (`cursor` on what it edits, `thinking: true`), renewed on each edit and by a heartbeat, and cleared with a 2s TTL when the run ends. Existing avatars and live cursors show it like a person.
- Status: progress goes to the room's Liveblocks feed `ai-status-feed` (payload `AiStatusMessage` in `types/tasks.ts`: `{ kind: started | processing | complete | error, text?, task?: design | spec, runId? }`, typed as `FeedMessageData`), trimmed to the last 30 messages. Clients validate every message with `parseAiStatusMessage` before showing it. `AiActivityProvider` (`components/editor/ai-activity.tsx`, inside the `RoomProvider`, wrapping both the canvas and the AI sidebar) reads the newest valid message and presence once per room and exposes `{ latest, isGenerating }`; `isGenerating` is true while anyone's presence has `thinking: true` or the newest status is unfinished and under 5 minutes old. The canvas pill (`AiStatusFeed`) and the AI sidebar both read it.
- Sidebar chat: the AI Architect panel's messages live in a separate room feed `ai-chat` (`AI_CHAT_FEED_ID`), never in `ai-status-feed`. Payload `AiChatMessage` in `types/tasks.ts` (`{ sender: { id, name, avatar, color? }, role: user | assistant, content, timestamp }`), validated with the Zod schema `aiChatMessageSchema` / `parseAiChatMessage` before it is sent and before it is rendered. Clients write it directly with `useCreateFeedMessage` (the first sender creates the feed with `useCreateFeed`); hooks in `hooks/use-ai-chat.ts`. `FeedMessageData` is the union of both payloads, since Liveblocks has one type for all feeds. Sender info comes from the sender's own client (their Liveblocks session info), so it is display data, not proof of identity.
- Failures publish an `error` status, keep the edits made so far, clear the presence and fail the run without retrying (a retry would replay the design on top of the partial result).
- The task needs `LIVEBLOCKS_SECRET_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` in the Trigger.dev environment. Task code cannot import `server-only` modules such as `lib/liveblocks.ts`; it creates its own Liveblocks client (`trigger/design/liveblocks-client.ts`).

### Spec Generation

- Input: current canvas graph and project context.
- Execution: durable background task via Trigger.dev.
- Output: Markdown technical spec saved to Vercel Blob (`specs/{projectId}/{specId}.md`, private) and linked to the project by a `ProjectSpec` record (`id`, `projectId`, `filePath` = blob URL, `createdAt`; no content in Prisma).
- Current flow (27): `POST /api/ai/spec` takes `{ roomId, chatHistory, nodes, edges }`, validated with the Zod schemas in `lib/spec-input.ts` (nodes/edges through the canvas snapshot parser, chat through `aiChatMessageSchema`). The project comes from `roomId` + the signed-in user (`getProjectAccess`), never from the client. It triggers `generate-spec` (`trigger/generate-spec.ts`, a `schemaTask` on the same schema plus `projectId`), records a `TaskRun` and answers `{ runId }`. `POST /api/ai/spec/token` gives a read token for that run (1h) only to the user who started it, and only while they can still open its project (owner or collaborator, same rule as the download route; 404 otherwise). The task prompts Gemini (`aiModel`) with a text description of the canvas and the chat transcript (`trigger/spec/instructions.ts`) and reports `{ status, text }` in run metadata; it then stores the spec and returns `{ specId, markdown }` (see Persistence below).
- Persistence and download (28): after generating, `generate-spec` saves the spec itself as its last step, as one new record, so the default retries (`trigger.config.ts`) never leave a duplicate (`trigger/spec/save-spec.ts`): it uploads the Markdown with `lib/spec-storage.ts` (no `server-only`, shared with the download route), then creates the `ProjectSpec` record through its own Prisma client (`trigger/spec/prisma.ts`, built by `createPrismaClient` in `lib/prisma-client.ts`, which `lib/prisma.ts` also uses); if the record fails, the blob is deleted only once a lookup confirms no record was written (if the lookup fails, the blob is kept). `GET /api/projects/[projectId]/specs/[specId]/download` (owner or collaborator) checks the session (401), project access and that the spec belongs to the project (404 for both, so neither can be probed), then streams the file from Blob as `text/markdown` with `Content-Disposition: attachment` (`{project-slug}-spec-{yyyy-mm-dd}.md`, `Cache-Control: private, no-store`); a missing blob is 404, a Blob error 502. Blob URLs never reach the client. The task needs `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` in the Trigger.dev environment besides `GOOGLE_GENERATIVE_AI_API_KEY`.
- Spec UI (29): `GET /api/projects/[projectId]/specs` (owner or collaborator; 401 / 404 like the download route) lists the project's specs newest first as metadata only, `{ specs: [{ id, fileName, createdAt }] }` (`ProjectSpecList` in `types/spec.ts`); `fileName` comes from `specFileName` in `lib/project-specs.ts`, shared with the download route. The AI sidebar's Specs tab (`components/editor/ai-specs-panel.tsx`) loads that list each time the tab opens (`hooks/use-project-specs.ts`). The preview modal reads the Markdown through the download route (`hooks/use-spec-content.ts`), keeps it only while the modal is mounted, and renders it with `react-markdown` + `remark-gfm` (raw HTML is not rendered). Downloads are plain links to the download route, so the browser saves the attachment. Client URLs are built by `lib/spec-routes.ts`. The Generate Spec button runs `useSpecRun` (`hooks/use-spec-run.ts`): canvas from `CollaborativeCanvasHandle.getSnapshot()`, chat from the `ai-chat` feed, `POST /api/ai/spec` + `/token`, followed with Trigger.dev Realtime (run metadata `text` as progress); the list reloads when the run ends.

AI calls run only inside Trigger.dev tasks and use `aiModel` from `lib/ai-model.ts` (currently `gemini-flash-latest`, Gemini free tier, for development). `GOOGLE_GENERATIVE_AI_API_KEY` (a Google AI Studio key) must be set in `.env.local` and in the Trigger.dev dashboard environment variables. `@ai-sdk/anthropic` stays installed: moving to Claude later only changes `lib/ai-model.ts` and the key (`ANTHROPIC_API_KEY`).

## Invariants

1. Request handlers do not run long-lived AI work — that belongs in background tasks.
2. Metadata and large generated artifacts are stored in separate layers.
3. Auth and ownership are enforced at every mutation boundary.
4. Client components are used only where browser interactivity or real-time state requires them.
5. The canvas schema must remain consistent between user-created content and imported templates.
