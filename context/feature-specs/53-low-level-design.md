Read `AGENTS.md`, `context/architecture-context.md` (AI Generation Model: Spec Generation and Build Pack Generation; AI Connections; Storage Model), `context/ui-context.md`, and specs 41, 45a, 46 and 47b before starting.

# 53: Low-level design per component, on demand

Status: approved (2026-12-22, decisions L1–L7 taken as proposed) and implemented (2026-12-22).

Today a design stops at the high level. The canvas says *what* the parts are and *who talks to whom*, and the build pack (46) writes "To define: …" wherever a coding agent needs more: fields, endpoints, message formats. This spec fills that gap. For any component, Ghost AI writes its low-level design (LLD): the API of a service, the tables of a database, the keys of a cache, the messages of a queue, and the request flows that cross it, step by step. The user can design one component, or every component in one run. The build pack and the technical spec then use these designs instead of "To define".

An LLD is a proposal, made to be read and challenged: every name follows from the canvas and the other designs, numbers the user did not give are marked "Assumed:", and what needs a business decision is listed as an open question, never guessed.

## What an LLD contains

Each component kind gets one of six design types. The model fills a structured document (Zod schema per type, so code can check it), and the app renders it.

| Design type | Kinds | Contents |
| --- | --- | --- |
| **Service** | service, function, worker, cron-job, container, api-gateway, webhook | responsibilities; endpoints (method, path, auth, request and response fields, status codes, errors, idempotency); events consumed and published; calls to other components; data access (store, entity, read or write, access pattern); trigger or schedule for workers and cron jobs; scaling and failure behaviour |
| **Data** | sql-database, nosql-database, cache, search-index, object-storage, data-warehouse, file-system | entities (fields with type, required, notes; primary key; indexes; relations); access patterns (who, which query, how often); cache keys (pattern, value, TTL, invalidation); storage paths; retention |
| **Messaging** | message-queue, event-stream, pubsub-topic | messages (name, fields, producers, consumers, ordering key); delivery guarantee; retries and dead-letter handling |
| **Edge** | load-balancer, cdn, dns, reverse-proxy, firewall, vpn | routing rules (match → target); health checks; TLS; caching rules; limits |
| **Client** | web-app, mobile-app, desktop-app | main screens or actions, the calls each one makes, local state worth knowing (offline, cache) |
| **Integration** | auth-provider, secrets-manager, monitoring, logging, feature-flags, third-party-api, payment-provider, messaging-provider | operations used, authentication, limits and quotas, failure handling, callbacks (webhooks) back into the system; secret *names* only, never values |

`user` and `admin` get no LLD (they are people). A node without a kind is offered "Give it a type first".

Every design also has: a one-paragraph summary, "Assumed:" lines, open questions, and **inconsistencies** (see Generation, step 2).

**Flows** belong to the project, not to one component: a flow is a named request ("Bob opens his short link") made of numbered steps, each `{ from, to, message, response?, note? }`, where `from` and `to` are canvas components and the step travels on a connection of the canvas. A component's design lists the flows it takes part in.

Field types use a small vocabulary so designs read the same everywhere: `string`, `text`, `integer`, `decimal`, `boolean`, `timestamp`, `date`, `uuid`, `enum(a|b|c)`, `json`, `list<type>`, `ref<Entity>`. Identifiers (paths, fields, entities, events) are in English; prose is in the user's language (spec 33).

## Implementation

1. Schemas (`lib/lld/schema.ts`, shared by the task, the routes and the client).
   - one Zod schema per design type, plus `designFlowSchema`; limits so a design stays readable: at most 25 endpoints, 15 entities, 40 fields per entity, 20 messages, 30 routing rules, 12 flows per project, 20 steps per flow, texts ≤ 300 characters, a whole design ≤ 40 000 characters as JSON
   - `designTypeOf(kind)` maps the 36 kinds to the six types (or none)

2. Freshness (`lib/lld/basis.ts`, pure, used by the task and the client).
   - `designBasisOf(canvas, nodeId)`: what the design was made from: the component's label, kind, technology and description, and each of its connections (other end's ID, label and kind; label, protocol, flow), sorted; plus a short hash
   - saved with each design; the client computes it again from the live canvas: same hash = **up to date**; different = **out of date**, with what changed ("connections changed", "technology changed: PostgreSQL → MySQL")
   - a design whose component was deleted is listed under "Removed components" until someone deletes it

3. Generation (`trigger/generate-lld.ts`, a `schemaTask`, on the starter's own connection with the chosen model and effort, as specs 45 and 45a).
   - payload: `projectId`, `roomId`, `nodeIds` (the components to design), `instruction?` (≤ 500 characters, "use cursor pagination"), `locale`, `connectionId`, `userId`, `modelId`, `effort`; never the key
   - input read in the task: the live canvas (`readCanvas`), the chat (`readRoomChat`), the latest technical spec, the latest build pack answers (the preferred stack), and the existing designs of the project
   - **step 1, contracts** (only when the run designs several components, or the project has no designs yet): one structured call returns the shared names: entities with the store that owns each, events with their topic, each service's endpoints (method and path only). Checked with code: owners exist on the canvas, names unique, design types right. Existing designs' names are kept as they are.
   - **step 2, one call per component**, in an order where what is referenced comes first: data, messaging, integrations, services, edge, clients. Each call gets the canvas, the contracts, the designs of its neighbours and the user's instruction. Checked with code:
     - schema and limits (an invalid answer is retried once, then that component fails and the run goes on)
     - references: a call must name an endpoint the target has, a data access an entity the store has, a consumed event one that its topic carries. A reference that does not resolve is **not** fixed silently: it is kept and listed in the design's inconsistencies ("Calls `POST /links/batch`, which the shorten API does not have")
     - each design is saved as soon as it passes: a failure at the 9th component keeps the first 8
   - **step 3, flows**: one structured call with all the designs. It writes or updates the flows (each canvas connection used by at least one flow when possible). Every step is matched to a connection of the canvas between its two components, in either direction. A step with no such connection is kept, marked "no connection on the canvas" and listed as an inconsistency. A run for one component only updates the flows it takes part in (at most 3 new ones).
   - rules in the instructions: design from the canvas, the chat, the spec and the answers; keep the technologies as they are (a PostgreSQL store gets SQL tables, a DynamoDB one keys and items, the 51 stack dialects); no requirement the user did not state; numbers not given are "Assumed:"; business choices become open questions
   - at most 30 components per run; one attempt (a retry would spend the user's credits again; each model call already retries transient errors); `maxDuration` 1800 (about one call per component plus two; check the Trigger.dev plan's limit and split runs in batches of 10 if it is lower)
   - progress in run metadata, worded per language by the client: `lldContracts`, `lldWriting` with `{ done, total, name }` ("Designing the URL store, 3 of 9…"), `lldFlows`, `lldReady`, the spec 45 failures, `lldFailed`
   - when a design is saved, the task posts to the room's `ai-status-feed` (`task: "lld"`) so every open client refreshes its list

4. Storage.
   - Prisma `ComponentDesign` (`id`, `projectId`, `nodeId`, `designType`, `basis` JSON (the freshness basis, small), `basisHash`, `filePath`, `createdBy`, `createdAt`) and `DesignFlowSet` (`id`, `projectId`, `flowCount`, `filePath`, `createdAt`); migration
   - contents in private Vercel Blob, like specs and packs: `lld/{projectId}/{nodeId}/{designId}.json` and `lld/{projectId}/flows/{setId}.json`; no content in Prisma
   - a new design of a component is a new record; the latest one counts (older ones stay for a later history view, not shown in v1)
   - flows: a run reads the latest set again just before saving and merges its flows by key, so two runs at once rarely lose each other's work (last writer wins on the same flow)

5. API (owner or collaborator, else 404; 401 when signed out; blob URLs never reach the client).
   - `POST /api/ai/lld` `{ roomId, nodeIds?, mode, instruction?, locale, modelId?, effort? }`: `mode` is `missing` (components without a design), `outdated` (missing and out of date) or `all`; `nodeIds` limits it to a selection. 409 `ai_not_connected`, 400 `invalid_model`, 400 `nothing_to_design`, 400 `too_many_components` (> 30) → `202 { runId, total }`. `POST /api/ai/lld/token` as for specs.
   - `GET /api/projects/[projectId]/designs` → `{ components: [{ nodeId, designId, designType, basisHash, createdAt }], flows: { setId, flowCount, createdAt } | null }`
   - `GET …/designs/[designId]` and `GET …/designs/flows` → the JSON, validated again on the way out
   - `GET …/designs/[designId]/export` and `GET …/designs/export` → Markdown (one component, or every component and the flows in one file)
   - `DELETE …/designs/[designId]` → removes a removed component's designs

6. UI.
   - **Properties panel**, for a component with a design type: a "Low-level design" section with its status (Not designed · Up to date · Out of date, with what changed · Designing…), **Design** (or **Open** and **Redesign**), and the model menu.
   - **Design view**: a wide glass panel on the right, over the AI sidebar's place (full screen on a phone). Header: icon, name, technology, status, Redesign (with an optional instruction field), Download (.md), Close. Tabs only for what the type has: Overview, API, Data, Messages, Rules, Flows, Questions. Endpoints and fields as compact tables in Geist Mono; inconsistencies in the warning tint at the top of Questions, with a count on the tab.
   - **Flows** drawn as sequence diagrams (`SequenceDiagram`, our own SVG: a lifeline per component with its icon, numbered arrows with the message in mono, responses dashed, steps with no canvas connection dashed in the warning tint). Clicking a step selects its connection on the canvas.
   - **Canvas**: a small document badge at the top-right corner of a designed component (amber dot when out of date), shown in both canvas styles, not in exports.
   - **Docs tab**: a third section, "Low-level design": "7 of 12 components designed · 2 out of date", **Design components…** (a dialog: missing / missing and out of date / all, the number of model calls it will make, the model menu), the list of components with their status (click opens the design view), the flows, Download all (.md).
   - command palette: "Design this component" (with a selection), "Design all components"; without a connection, "Connect your AI" (spec 45)
   - while running: the status line and a toast "Designs ready — Open", like specs
   - all text in `messages/en.json` and `fr.json`

7. Play mode (decision L4).
   - the project's flows appear in play mode's flow picker under "Designed flows", next to the template scenarios and the request paths: each step plays on its connection with its message (the 47b caption); steps without a connection are skipped, with a line saying how many

8. Build pack and technical spec.
   - the build pack (46) reads the latest designs: it writes one file per designed component (`context/lld/{slug}.md` in the split layout, `lld/{slug}.md` in the single one) plus `flows.md`; each feature spec copies the contracts of the components it builds (its endpoints, entities, messages) and links to their files; "To define" stays only for components without a design, and the progress tracker lists them; `AGENTS.md` says when to read the `lld` files
   - the technical spec's "Data model" and "APIs" sections use the designs when there are some, and say which components have none
   - a pack or spec built while some designs are out of date says so in its overview

9. Checks and docs.
   - `npm run lld:check` (offline): schemas and limits, `designTypeOf` for every kind, freshness basis and its reasons, contracts checks, reference resolution and inconsistencies, generation order, flow steps matched to connections, the flow-set merge, Markdown export, and the whole task core on a mock model with the URL shortener template (all components, then one component with an instruction, in English and French)
   - `pack:check` extended: `lld` files in both layouts, contracts copied into feature specs, "To define" only where a design is missing
   - `architecture-context.md` (LLD generation, storage, routes), `project-overview.md` (the core flow), `ui-context.md` (design view, badge, sequence diagrams), `redesign-roadmap.md`

## Decisions to validate

| # | Question | Proposal |
| --- | --- | --- |
| L1 | Where designs live | Vercel Blob + a Prisma record per design, like specs and packs. Not in the Liveblocks room: every client downloads the room when it opens a project, and 30 designs would weigh on each load |
| L2 | Editing a design | Not by hand in v1: **Redesign** with an instruction ("add pagination", "use soft deletes"). A form editor for fields and endpoints is a later spec |
| L3 | "Design all" cost | Before starting, the dialog says how many model calls it will make (components + 2) on the user's key; at most 30 components per run |
| L4 | Flows in play mode | Yes: designed flows play on the canvas like template scenarios, so any user design can be played, not only templates |
| L5 | Build pack | One `lld` file per component plus `flows.md`, and each feature spec copies the contracts it needs; "To define" stays only where a design is missing |
| L6 | Technical spec | Uses the designs in its data model and API sections |
| L7 | Templates | No pre-written designs for the 8 templates in v1; the user designs them like any canvas (a later spec can ship them) |

## Scope limits

- no code generation, no OpenAPI, SQL migration or Protobuf files in v1 (the Markdown designs are what agents read; exporting formal schemas can come later)
- no manual editing (L2), no version history view, no comments on designs
- no design for people (`user`, `admin`) or kind-less shapes
- at most 30 components per run and 12 flows per project
- designs never change the canvas: a missing connection or component is reported as an inconsistency, not drawn

## Check when done

- on the URL shortener template, "Design all" designs its 9 components and writes its flows: the redirect API reads `links` from the URL store and the cache by the same names those designs define, the click events topic carries the event the redirect API publishes and the analytics consumes, and every flow step lies on a canvas connection
- in the AWS / DynamoDB stack the URL store has keys and items, in the agnostic / PostgreSQL stack tables and indexes
- designing one component with an instruction changes that design only and the flows it takes part in
- renaming the cache's technology or removing one of its connections makes its design "out of date", with the reason; deleting a component moves its design to "Removed components"
- a reference the model gets wrong appears as an inconsistency, not as a silent fix
- a run stopped by a provider error keeps the designs already saved; the key never appears in the payload, logs, metadata or files
- the design view, the badge and the Docs section in English and French, light and dark, at 390, 768 and 1280 px; keyboard and screen reader reach every tab, table and step
- designed flows play in play mode
- a build pack made after "Design all" has the `lld` files and no "To define" for designed components; the technical spec's data model and APIs follow the designs
- `npm run build`, lint, `i18n:check`, `canvas:check`, `ai:check`, `pack:check` and the new `lld:check` pass
