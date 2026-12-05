Read `AGENTS.md`, `context/redesign-roadmap.md` (D7) and spec 16 before starting.

Make connections say how components talk, like a senior engineer's diagram: synchronous or asynchronous, which protocol, what action, and draw them with Excalidraw's flexibility (routing, stroke, arrowheads).

## Implementation

1. Data model (additive; edges without the new fields render as today).
   - `CanvasEdgeData` gains optional fields:
     - `flow?: "sync" | "async" | "stream" | "replication" | "dependency"`
     - `protocol?: string` — preset ID or free text (max 24 chars)
     - `routing?: "elbow" | "curved" | "straight"` (default `elbow`, today's smooth-step)
     - `stroke?: "solid" | "dashed" | "dotted"` — explicit override; otherwise derived from `flow`
     - `arrowheads?: { start: ArrowHead; end: ArrowHead }` with `ArrowHead = "none" | "arrow" | "triangle" | "dot" | "bar"` (default end `arrow`, start `none`)
     - `note?: string` — small annotation such as "≈ 12 ms", "5k req/s", "only on a miss" (max 32 chars)
   - `label` stays: the action, written as a verb ("writes orders", "reads profile", "publishes OrderPlaced")
   - update the snapshot parser, spec input and AI tool schemas

2. Visual grammar (documented in `ui-context.md`).
   - `sync` solid; `async` dashed; `stream` dashed with a slow flowing animation; `replication` dotted, double-headed; `dependency` dotted, no animation
   - request/response can be shown with two heads (`start: arrow`)
   - the label pill reads `protocol · action` with the protocol in Geist Mono (e.g. `gRPC · charge card`); the note sits as a smaller muted badge next to it
   - in Sketch mode the path is drawn with rough.js, seeded by edge ID

3. Protocol presets (`lib/edge-protocols.ts`): HTTPS, HTTP/2, REST, GraphQL, gRPC, WebSocket, SSE, TCP, UDP, SQL, Redis protocol, AMQP, Kafka, MQTT, SMTP, S3 API, webhook, mTLS. Picking a preset can set a default `flow` (Kafka → stream, AMQP → async, SQL → sync).

4. Renderer (`components/editor/canvas-edge.tsx`).
   - paths: elbow = smooth-step, curved = bezier, straight = straight line (React Flow path helpers)
   - custom SVG markers per arrowhead type, colored like the stroke, both themes
   - flow animation: CSS `stroke-dashoffset`, paused with reduced motion and while the canvas has more than 150 edges
   - keep the wide invisible hit area, dim-at-rest and brighten-on-hover behavior
   - inline editing from spec 16 stays for the action label; protocol, flow and note are edited in the properties panel (spec 39)

5. Connector defaults.
   - a new edge copies the last used routing, stroke and arrowheads (per user, local), like Excalidraw
   - connecting from a queue or stream defaults `flow` to `async`

## Scope Limits

- no free-floating arrows that are not attached to nodes (keep every edge between two nodes)
- no edge bending points / manual waypoints in this spec
- the properties panel UI is spec 39

## Check When Done

- Each flow renders with its stroke, heads and (for streams) animation, in both themes and both canvas styles.
- Labels show protocol, action and note; old edges with only a label render as before.
- Routing switches between elbow, curved and straight without losing the label position.
- New fields survive save, reload and two-client sync.
- `npm run build` and lint pass.
