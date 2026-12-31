# Ghost AI

## Overview

Ghost AI is a real-time collaborative system design workspace. Users describe a system in plain English, an AI agent maps that system onto a shared canvas, collaborators refine the architecture, and the app generates a technical specification from the resulting graph.

## Goals

1. Let authenticated users create and manage architecture projects.
2. Provide a collaborative real-time canvas for system design.
3. Let users import prebuilt starter system designs into the canvas.
4. Let AI generate an initial architecture from a natural language prompt.
5. Let collaborators refine the generated architecture.
6. Convert the final graph into a persistent Markdown technical spec.
7. Turn the finished design into a build pack a coding agent can build from (since 46).

## Core User Flow

0. A visitor sees the public home page (spec 52): what Ghost AI does, a real example that plays, the templates. "Start designing" or a template opens sign-up.
1. User signs in.
2. User connects their own AI provider (Anthropic, OpenAI, Google or an OpenAI-compatible service) with their API key, once, in AI settings (spec 45). Without it the AI features ask them to connect first; the home's prompt box says so before they type anything (spec 45a).
3. User creates or selects a project.
4. User enters the project workspace.
5. User optionally imports a starter system design template into the canvas.
6. User prompts the AI to generate or extend the system design.
7. AI generates nodes and edges in the shared canvas.
8. Collaborators edit and refine the design.
9. User triggers spec generation.
10. App persists the generated Markdown spec.
11. User reviews or downloads the spec.
11a. User designs one component or all of them (spec 53): Ghost AI writes each component's low-level design (its API, data, messages or rules) and the request flows, on the user's own key; designs show as up to date or out of date as the canvas changes.
12. User generates a build pack (spec 46): answers a short questionnaire (prefilled from the canvas, then from the last pack), and Ghost AI writes `AGENTS.md`, the context files and numbered feature specs from the canvas, the chat and the latest spec.
13. User previews or downloads the pack (.zip) and hands it to a coding agent.

## Features

### Authentication and Projects

- User sign-in and route protection.
- Project creation, ownership, and collaborator access.
- Project list and workspace navigation.

### Collaborative Canvas

- Shared real-time canvas using Liveblocks and React Flow.
- Live cursors, presence indicators, and node/edge editing.
- Canvas snapshots persisted to the filesystem.

### Starter System Designs

- A curated library of prebuilt system design templates.
- Users can import a starter template into the canvas at any point during editing.
- Templates are static canvas snapshots loaded directly into the active room.
- Covers common patterns: monolith, microservices, event-driven, serverless, and more.

### Bring Your Own AI (spec 45)

- Ghost AI does not pay for AI: each user connects their own provider account (Anthropic, OpenAI, Google, or an OpenAI-compatible gateway such as OpenRouter, Groq or RodiumAI) with an API key and a model.
- The connection is tested (the model must be able to call tools) before it is saved; the key is stored encrypted and never shown again (only its last 4 characters).
- A run uses the key of the person who starts it, including a collaborator's run in someone else's project. A user without a connection cannot start a design or a spec.
- Users pick the model and the reasoning effort (Low, Medium, High, and Max where the model has it) per prompt, from a model menu under the AI composer, next to Generate spec and in the home's prompt box (spec 45a). One key covers every model of its provider (every curated Claude, GPT or Gemini model; for an OpenAI-compatible gateway, the model IDs the user saves), so switching never asks for the key again. The last model and effort used become the defaults; Medium is the default effort.
- One connection per user; no per-project or shared keys, no free allowance, metering, billing or spending limits, no local models (runs happen on Trigger.dev's servers).

### AI Architecture Generation

- AI generates a system design from a user-supplied prompt.
- Output is structured as canvas nodes and edges written into the shared room.
- Generation runs as a durable background task.

### Spec Generation

- The current canvas graph is converted into a Markdown technical specification.
- Specs are persisted as files and linked to the project in the database.
- Users can view and download generated specs.

### Low-Level Design (spec 53)

- For any component with a type, Ghost AI writes its low-level design: the endpoints of a service, the tables or keys of a store, the messages of a queue, the routing rules of an edge component, the screens of a client, the operations of an integration; plus the project's request flows, step by step on the canvas connections, drawn as sequence diagrams.
- One component (properties panel, palette, design view) or several in one run ("Design components…": missing, missing and out of date, or all; the dialog says how many model calls it makes; at most 30 components per run).
- A design is a proposal: numbers nobody gave are "Assumed:", business choices are open questions, and a reference the model gets wrong is listed as an inconsistency, never fixed silently. Designs never change the canvas.
- Each design knows what it was made from: it shows as out of date, with what changed, when its component or its connections change; designs of deleted components wait under "Removed components" until deleted.
- No manual editing in v1: **Redesign** with an optional instruction. Downloads as Markdown (one component or everything). Designed flows play in play mode. The build pack and the technical spec use the designs.

### Build Packs (spec 46)

- A build pack is what a coding agent (Claude Code, Codex, Cursor…) needs to build the designed system step by step: `AGENTS.md`, context files (overview, architecture, code standards, workflow, progress tracker) and 4–20 numbered feature specs in dependency order, in one layout (split into `context/` files, or a single `AGENTS.md`).
- Written on the user's own AI connection from the canvas, the AI chat, the latest technical spec and a questionnaire of at most six questions (only the layout required).
- Version 1 is high-level design only: low-level details the canvas does not give are marked "To define" and gathered as open questions; numbers nobody gave are marked "Assumed". Since 53, designed components get their own `lld` file, each feature spec copies the contracts it builds, and "To define" stays only for components without a design.
- Packs are stored as zips, listed in the AI sidebar's Docs tab with a preview, and downloaded as .zip. Regenerating makes a new pack; older ones stay listed. No editing in the app, no code generation, no push to a repository.

## Scope

### In Scope

- Authentication and route protection
- Project creation and ownership
- Collaborator access by project
- Starter system design template library and import
- Real-time shared canvas with nodes, edges, and presence
- AI-powered architecture generation from prompts
- AI-powered Markdown spec generation from the canvas graph
- AI-powered build packs for coding agents (high-level design only; spec 46)
- AI-powered low-level design per component and request flows (spec 53)
- Each user's own AI provider connection (bring your own key)
- Persistent storage for project metadata and generated artifacts
- Spec download

### Out Of Scope

- Billing and subscription systems (including AI usage metering, free allowances and spending limits)
- Enterprise permission tiers beyond owner and collaborator
- Versioned spec history and review workflows
- Production object storage migration
- Mobile-native applications

## Success Criteria

1. A signed-in user can create and open a project.
2. Multiple users can collaborate in the same canvas simultaneously.
3. A user can import a prebuilt starter design into the canvas.
4. AI can generate an architecture into the shared room from a prompt, on the starting user's own AI connection.
5. The graph can be converted into a persisted Markdown spec.
6. Project metadata and generated artifacts are stored in the correct layers.
7. A finished design can be turned into a build pack a coding agent can follow, downloadable as a zip.
