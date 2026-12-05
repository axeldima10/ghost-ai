Read `AGENTS.md`, `context/redesign-roadmap.md` (D6, D7) and `context/architecture-context.md` before starting.

Turn generic boxes into real system design components: every node can say what it is (load balancer, cache, queue…) and which technology implements it (Redis, Kafka, PostgreSQL…), with the industry-standard shape and icon.

## Implementation

1. Data model (additive, backward compatible).
   - `CanvasNodeData` gains optional fields:
     - `kind?: ComponentKind` — what the component is
     - `tech?: string` — technology ID from the catalog (e.g. `redis`) or free text (max 40 chars)
     - `description?: string` — one line of detail shown as the subtitle when there is no tech, e.g. "TTL 10 s", "topic: orders" (max 80 chars)
   - nodes without `kind` stay plain shapes, exactly as today
   - update `parseCanvasSnapshot`, `toCanvasSnapshot`, `spec-input` and the AI tool schemas to accept and keep these fields; document them in `architecture-context.md`

2. Component catalog (`lib/system-components.ts`).
   - each kind: `id`, label key (i18n), category, default shape, default palette color, default size, Lucide icon
   - categories and kinds (≈30):
     - **Clients:** web app, mobile app, desktop app, user / actor, admin
     - **Edge & network:** DNS, CDN, load balancer, API gateway, reverse proxy, firewall / WAF, VPN
     - **Compute:** service, serverless function, worker, cron job, container
     - **Data:** SQL database, NoSQL database, cache, search index, object storage, data warehouse, file system
     - **Messaging:** message queue, event stream, pub/sub topic, webhook
     - **Platform:** auth / identity provider, secrets manager, monitoring, logging, feature flags
     - **External:** third-party API, payment provider, email / SMS provider
   - shapes follow industry convention: databases and storage = cylinder, queues = a "queue" shape (new: horizontal cylinder), load balancer / gateway = hexagon, clients = rectangle with a device icon, user = circle with a person icon, external = dashed-outline rectangle

3. Technology catalog (`lib/technologies.ts`).
   - ≈60 common technologies mapped to kinds: PostgreSQL, MySQL, MongoDB, DynamoDB, Cassandra, Redis, Memcached, Elasticsearch, S3, GCS, Kafka, RabbitMQ, SQS, SNS, Pub/Sub, NGINX, HAProxy, Cloudflare, CloudFront, AWS ALB, API Gateway, Kong, Lambda, Cloud Run, Kubernetes, Docker, Node.js, Go, Next.js, React, iOS, Android, Stripe, Twilio, SendGrid, Auth0, Clerk, Okta, Snowflake, BigQuery, ClickHouse, Prometheus, Grafana, Datadog, OpenAI, Anthropic…
   - logos from `simple-icons` (CC0 SVG data, tree-shaken by import) rendered monochrome in the node's text color by default; a technology without a logo shows its name only
   - nominative use only: logos identify the technology, never imply endorsement; keep the list in one file so it is easy to audit

4. Rendering.
   - node shows: kind icon (or tech logo when set), label, subtitle = tech name or description, in the slots from spec 36
   - an empty label falls back to the kind's name ("Cache")

5. Library panel (opened by the K tool from spec 35).
   - glass panel on the left: search field (matches kind names in both languages, technologies and aliases: "lb", "redis", "file d'attente"), category sections, a "Recently used" row, and a "Layout" section that spec 40 fills with zones
   - each item shows icon + name; drag onto the canvas or click to place at the center of the view
   - dropping a technology creates its kind with `tech` set (dropping "Redis" = cache + redis)
   - primitive shapes remain in the tool bar for free drawing

6. Spec generation reads `kind` / `tech` / `description` when present and only falls back to the shape when `kind` is missing (`trigger/spec/instructions.ts`).

## Scope Limits

- editing kind / tech on an existing node is the properties panel (spec 39)
- no cloud-provider-specific icon packs (AWS/GCP/Azure) in this spec
- no custom user components or saved libraries

## Check When Done

- Old canvases load unchanged; new fields survive save / reload and two-client sync.
- The library finds components by English, French and technology names.
- Dropping a technology creates the right kind with its logo and subtitle.
- Spec generation names components by kind and technology.
- `npm run build` and lint pass; the snapshot script covers nodes with and without the new fields.
