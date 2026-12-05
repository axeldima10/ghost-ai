Read `AGENTS.md`, `context/redesign-roadmap.md`, `context/architecture-context.md` (AI Generation Model) and specs 37, 38 and 40 before starting.

Make Ghost AI draw like a senior engineer: real components with technologies, meaningful connections, zones, and notes that explain the important decisions; and make the spec reflect all of it.

## Implementation

1. Tools (`trigger/design/canvas-tools.ts`).
   - `addNode` / `updateNode` accept `kind`, `tech`, `description`; the shape and default color come from the kind unless the model overrides them
   - `addEdge` / `updateEdge` (new) accept `label` (action), `flow`, `protocol`, `note`, `arrowheads`; `routing` defaults to elbow
   - new `addZone` (label, zoneKind, the node IDs it contains; the tool computes the bounds with padding and re-parents the nodes), `addNote` (text, tone, near a node ID)
   - validation messages stay model-correctable; catalog IDs are listed in the tool descriptions

2. Instructions (`trigger/design/instructions.ts`), rewritten around a senior's method:
   - read the request for scale and constraints; if the user gave none, assume reasonable ones and state them in a note of tone `info` ("Assumed: 10k req/s peak, global users")
   - choose components from the catalog with a technology when it matters (cache → Redis), never a bare "Database"
   - every edge has an action label and a protocol; async work goes through a queue or stream with `flow: async`; replication is drawn as replication
   - group by zones when deployment matters (public subnet for load balancers, private subnet for services and data, region boundaries for multi-region)
   - add 1–3 notes for the key trade-offs or risks (single points of failure, consistency choice, hot keys)
   - layout: left-to-right tiers (clients → edge → services → data), aligned rows, zones not overlapping, using `lib/canvas-layout.ts`
   - write labels, notes and the summary in the request's locale (spec 33), keeping technology names as is
   - stay within ≈20 components for a new design; when extending, touch only what the request needs

3. Steps and quality.
   - raise the step budget to fit the larger tool set (measure; keep the 300s max duration)
   - after the tools finish, a final pass checks with code, not with the model: no edge without a label, no node overlapping another, no node outside its zone; problems are fixed by the tools when possible and listed in the summary otherwise

4. Spec generation (`trigger/spec/instructions.ts`).
   - describe the canvas with kinds, technologies, zones, flows, protocols and notes
   - required sections include: overview, requirements (functional, non-functional with the stated or assumed numbers), architecture by zone, components (role, technology, scaling, failure mode), data flows (each labeled edge as a step), data model, APIs, consistency and caching strategy, trade-offs and decisions (from notes), risks, open questions
   - keep the "no invented requirements; mark assumptions" rule

5. Evaluation.
   - add `scripts/eval-design-agent.ts` with 5 reference prompts (URL shortener, chat app, e-commerce checkout, news feed, video upload pipeline) run against a throwaway room; it prints a scorecard: % nodes with kind, % with tech, % edges with action + protocol, zones used, notes used, overlaps
   - record the first scores in `progress-tracker.md`

## Scope Limits

- no new UI (the existing chat and status feeds show the run)
- do not change the API routes beyond the locale from spec 33
- keep Gemini as the development model (`lib/ai-model.ts`); the tools must also work with Claude later

## Check When Done

- A fresh "Design a URL shortener" produces catalog components with technologies, labeled edges with protocols and flows, at least one zone and one note, with no overlaps.
- Extending a design keeps existing nodes in place.
- The generated spec covers the new sections and cites zones, flows and notes.
- The eval scorecard runs and is recorded.
- `npm run build`, lint and `trigger.dev deploy --dry-run` pass.
