# Redesign Roadmap — Premium UX, i18n and Senior-Grade System Design

Status: **draft, waiting for validation**. No spec below is implemented. Specs 31–44 live in `context/feature-specs/`. Implement them in order, one unit at a time (`ai-workflow-rules.md`), and update `ui-context.md`, `architecture-context.md` and `progress-tracker.md` as each one lands.

## Why

1. **The look is generic.** A dark-only shadcn workspace with a cyan accent. The goal is the premium "Apple glass" feel of the tontouma-dashboard reference (frosted floating chrome, soft backdrop glows, ink-navy text, spring motion), with a light and a dark theme.
2. **The canvas is a generic diagram tool, not a system design tool.** Today a node is `{ label, color, shape }` and an edge is `{ label }`. There is no component type (load balancer, cache, queue…), no technology (PostgreSQL, Redis, Kafka), no sync/async distinction, no protocol, no zones (VPC, region, tier) and no annotations. The spec generator even guesses a component's role from its *shape*. A senior engineer's diagram says *what* each box is, *how* boxes talk and *where* they run. The reference course (designed-to-scale) does exactly that: nodes carry a subtitle (`Redis`, `TTL 10 s`, `topic: orders`), edges carry protocols and interactions (`gRPC`, `HTTPS + JSON`, `WebSocket`, `cross-zone replication`, `only on a miss`), dashed lines for async, two-headed arrows for request/response, and small notes (`≈ 12 ms`, `80%`).
3. **English only, with technical wording.** The app must speak French and English, in plain, human words.
4. **Drawing feel.** Excalidraw's strengths: a hand-drawn font, a top tool island with number shortcuts, a contextual properties panel, three arrow types (sharp, curved, elbow), arrowheads on either end, solid/dashed/dotted strokes.

## Decisions to validate

| # | Decision | Recommendation |
| - | -------- | -------------- |
| D1 | Themes | Light **and** dark, following the system by default, switchable (light = mist glass like tontouma; dark = graphite glass). Replaces "dark only". |
| D2 | Color system | 60/30/10 adapted to a tool: 60% neutral glass surfaces, 30% ink (text, icons, primary buttons in ink navy), 10% one accent — **Ghost violet** — for the main call to action, selection, focus and AI. Cyan is retired. Node colors and status colors are content/semantic, outside the rule. |
| D3 | Fonts | UI stays **Geist** (already loaded, very legible). Canvas: **Excalifont** in Sketch mode, Geist in Clean mode. **Geist Mono** for technologies, protocols and numbers. (Alternative: Urbanist for the UI, as in tontouma.) |
| D4 | Canvas style | A per-user **Sketch / Clean** switch (rendering only, nothing stored in the diagram). Sketch = hand-drawn strokes (rough.js) + Excalifont; Clean = crisp strokes. Default: Sketch. |
| D5 | i18n | `next-intl` without locale in the URL (the app is behind sign-in): locale from a cookie, then `Accept-Language`, default English. French and English. AI replies and generated specs follow the user's language. |
| D6 | "Real components" | A system design **component catalog** (≈30 kinds: client, CDN, DNS, load balancer, API gateway, service, worker, cache, SQL/NoSQL database, queue, stream, object storage, search, auth, third-party…) each with its standard shape and icon, plus an optional **technology** (PostgreSQL, Redis, Kafka, S3, Stripe…) shown with its official logo. Primitive shapes stay available. |
| D7 | Data model | Additive and backward compatible: new optional node fields (`kind`, `tech`, `description`), edge fields (`flow`, `protocol`, `routing`, `stroke`, `arrowheads`), new node types for zones and notes. Node colors become theme-aware palette names; old hex values keep loading. |

## On the 60/30/10 tip

The rule is sound (it comes from interior design and keeps a page calm), but it was written for marketing sites, where one button must win. In a canvas tool the user's diagram is the content, so the chrome must stay quiet and let the diagram carry the color. Of the three combinations: black + white + lime is a common startup cliché and lime has poor contrast on white; navy + cream + coral is warm and readable, but coral reads as "error" next to red in a tool; forest + beige + violet is a nice brand but its earthy tones fight with glass. The recommendation (D2) keeps the rule's spirit with **mist + ink navy + Ghost violet**: navy ink is what makes tontouma feel premium, and violet is already Ghost AI's AI color, so brand and AI become one identity.

## Specs, in order

| Spec | Unit | Depends on |
| ---- | ---- | ---------- |
| 31 | Design tokens and themes (light/dark glass, palette, fonts, motion, backdrop) | — |
| 32 | i18n foundation (next-intl, FR/EN, language switch, Clerk localization, voice guide) | — |
| 33 | Translate the workspace and AI (all editor strings, AI language) | 32 |
| 34 | App shell and projects home redesign | 31, 32 |
| 35 | Workspace chrome redesign (tool island, floating islands, AI sidebar, dialogs) | 31, 33 |
| 36 | Canvas visual language (Sketch/Clean, theme-aware node palette, node anatomy) | 31 |
| 37 | System component catalog (kinds, technologies, icons, library panel) | 36 |
| 38 | Edge semantics (flow, protocol, routing, stroke, arrowheads, flow animation) | 36 |
| 39 | Properties panel (contextual, replaces the color toolbar) | 37, 38 |
| 40 | Zones and notes (VPC/region/tier boundaries, sticky notes, free text) | 36 |
| 41 | AI senior architect (design agent + spec generation on the new model) | 37, 38, 40 |
| 42 | Starter templates v2 (real architectures) | 37, 38, 40 |
| 43 | Delight pass (command palette, shortcuts sheet, toasts, onboarding, motion) | 35 |
| 44 | Accessibility and quality pass | all |

## Phase 2 (decided 2026-12-07)

Order: 45 → 45a → 46 → 47 → 48 → 49, then 44 last so the quality pass covers everything. One spec at a time: each is written just before it is implemented and approved by the user first.

| Spec | Unit | Depends on |
| ---- | ---- | ---------- |
| 45 | AI providers: each user connects their own key (Anthropic, OpenAI, Google, OpenAI-compatible such as RodiumAI); required, no free allowance | 41 |
| 45a | Model picker and effort per prompt (one key, any of its models; Low / Medium / High); connection visible on the home page before the prompt (asked by the user, 2026-12-07) | 45 |
| 46 | Build pack v1: AGENTS.md (one file, or split into context files) plus feature specs in order, from the canvas and a short questionnaire; HLD only, "To define" where the LLD is missing | 45 |
| 47 | Play mode and animated export (MP4, GIF) | 43 |
| 47a–47c | Lessons, concrete requests, story videos (done in code) | 47 |
| 48 | Component icons (done in code) | 37 |
| 49 | Premium video renderer (spec written, see the tracker) | 47 |
| 50 | Connections like Excalidraw (done in code) | 38 |
| 51 | Templates you can trust and stack picker (done in code) | 42 |
| 52 | Landing page (public, premium; implemented 2026-12-19) | 34 |
| 52a | Landing redesign and guided example (paykko-inspired look, sun / moon and flag controls, explanation card on the diagram, teacher-style texts; implemented 2026-12-22) | 52 |
| 52b | Landing premium pass (product in the hero, no eyebrows, scenes that play once, CSS motion system, footer mast; following the Charis Academy design rules; approved with P1–P6 and implemented 2026-12-30) | 52a |
| 53 | LLD per component, on demand (data model, API, sequence flows), plus "all services"; feeds the build pack. Spec `53-low-level-design.md` (approved with L1–L7 as proposed; implemented 2026-12-22) | 46 |
| 44 | Accessibility and quality pass (moved last) | all |

Suggested batches: **A** 31–33 (foundations) → **B** 34–35 (chrome) → **C** 36–40 (canvas and system design) → **D** 41–42 (AI and content) → **E** 43–44 (polish).

## References

- tontouma-dashboard (`app/globals.css`): glass tokens (`--glass`, `--glass-strong`, `--glass-border`, `--glass-highlight`, layered `--glass-shadow`), `backdrop-filter: blur(24px) saturate(170%)`, fixed radial-gradient backdrop with slowly drifting blobs and a faint grain, `--ease-spring` / `--ease-out-expo`, staggered entrances, `prefers-reduced-transparency` and `prefers-reduced-motion` fallbacks, `kicker` labels, shimmer skeletons.
- designed-to-scale: node label + subtitle, edge labels for protocol / interaction / latency, dashed async edges, two-headed request/response arrows, red/amber/green/violet tones for states, small numeric notes, JetBrains Mono, warm pastel fills with dark ink strokes.
- Excalidraw: Excalifont (hand-drawn), tool island with number shortcuts, contextual properties panel, arrow types sharp / curved / elbow, arrowheads (none, arrow, triangle, bar, dot) per end, solid / dashed / dotted strokes, stroke width, "sloppiness", element library.
