Read `AGENTS.md`, `context/redesign-roadmap.md` and specs 18, 37, 38 and 40 before starting.

Replace the three generic starter templates with a gallery of real, well-known architectures drawn the way a senior engineer would, so users can learn from them and start faster.

## Implementation

1. Templates (move to `lib/starter-templates/`, one file per template, an index exporting `CANVAS_TEMPLATES`).
   - URL shortener (read-heavy, cache-aside, ID generation)
   - Real-time chat (WebSocket gateway, presence, message store, fan-out)
   - E-commerce checkout (API gateway, order / payment / inventory services, saga with a queue, Stripe)
   - News feed (fan-out on write vs. read, timeline cache, celebrity case as a note)
   - Video upload and streaming (object storage, transcoding workers, CDN)
   - Rate limiter (token bucket in Redis, gateway placement)
   - Event-driven microservices (event stream, consumers, dead-letter queue)
   - Monolith to start (web app, single service, one database, a note on when to split)
   - every template uses catalog kinds + technologies, labeled edges with flow and protocol, zones where deployment matters and 1–3 notes on trade-offs
   - names, descriptions, labels and notes are translated (template text comes from messages, not hard-coded English)

2. Metadata per template: `category` (Classic interview, Infrastructure, Starting point), `level` (beginner / intermediate / advanced), `tags` (caching, queues, real-time…).

3. Gallery modal.
   - glass dialog with category filter chips and a search field
   - cards: preview (update `TemplatePreview` to draw zones, kinds' shapes and dashed async edges), name, one-line description, level badge
   - selecting a card opens a larger preview with "What you'll learn" bullets and two actions: "Replace canvas" and "Add to canvas" (placed to the right of existing content, with fresh IDs)
   - import stays one undo step through `useReplaceCanvas` / a new `useAppendCanvas`

4. Keep `instantiateTemplate` (fresh IDs per import) and extend it to remap `parentId`.

## Scope Limits

- no user-saved templates
- no server storage for templates
- templates must validate through `parseCanvasSnapshot` (add them to the snapshot script)

## Check When Done

- Eight templates import correctly (replace and add), in both languages, and pass the snapshot script.
- Previews show zones, shapes and async edges.
- Import is one undo step and syncs to a second browser.
- `npm run build` and lint pass.
