Read `AGENTS.md`, `context/feature-specs/42-starter-templates-v2.md`, `context/feature-specs/47a-lesson-mode.md`, `context/feature-specs/47b-concrete-requests.md`, `context/feature-specs/47c-story-videos.md`, `context/feature-specs/48-component-icons.md` and `context/ui-context.md` before starting.

# 51: Templates you can trust, in the stack you choose

Asked by the user on 2026-12-08. Looking at the URL shortener template, they asked whether "HTTPS · opens and creates links" between the browser and the load balancer is what really happens. It isn't. They also want to choose the technologies their solution is built with: a URL shortener in Node.js and Go at the same time is not a choice most teams would make.

Comes after 50 (connections), before 49 (video).

## What is wrong today (audit of the 8 templates, 2026-12-08)

**Vague connection labels.** The label is a loose verb, not what travels on the wire:

| Template | Connection | Label today | What really travels |
| --- | --- | --- | --- |
| URL shortener | Browser → Load balancer | opens and creates links | `POST /api/links` and `GET /{code}` |
| News feed | Mobile app → API gateway | posts and reads | `POST /v1/posts` and `GET /v1/feed` |
| Rate limiter | API clients → Load balancer | calls the API | `GET` / `POST /v1/*` with an API key |
| Monolith | Browser → Web app | loads pages, calls the API | `GET /` pages and `fetch /api/*` |
| Monolith | Web app → Database | reads and writes | `SELECT` / `INSERT … ` over a pool |

Most other labels are correct but say what the service does, not the request ("creates the order"). The scenarios (47b) already carry the exact messages (`POST /api/links · { "url": … }`, `PutItem { code: … }`), so the canvas and the story disagree in tone.

**Stacks nobody would pick on purpose.**

| Template | Services today |
| --- | --- |
| URL shortener | Node.js and Go |
| Realtime chat | Go and Node.js |
| Checkout | Spring Boot, Go and Java |
| Event-driven | Node.js, Java, Go and Node.js |

Polyglot systems exist, but in a template the mix reads as noise, and it hides the lesson. The infrastructure also mixes one cloud's managed services with self-hosted ones without saying why: AWS ALB, DynamoDB and SQS next to Kafka and ClickHouse.

**Technology-bound texts.** Scenario messages and some notes name one product: `PutItem` (DynamoDB), "a cache-aside Redis". Changing the technology on the canvas leaves them wrong.

## 1. Connection labels say what travels

- **Rule:** a connection's label is the concrete request or message, in its protocol's own words, not translated:

  | Protocol | Label form | Example |
  | --- | --- | --- |
  | HTTP(S) | method and path | `POST /api/links` |
  | gRPC | method | `ReserveRange` |
  | SQL | statement and table | `INSERT links` |
  | Key-value, document | operation | `GET url:{code}`, `PutItem links` |
  | Queue, stream | event or command name | `ClickRecorded` |
  | WebSocket | frame type | `message.send` |
  | CDN, object storage | request | `GET /videos/{id}/seg-42.ts` |

- **Two requests on one connection:** joined with " · ", for example `POST /api/links · GET /{code}`. A connection carrying more than two requests gets the main one and the note "+ 3 more". The full list is in its hover card and properties.
- **The human sentence** ("creates a short link") moves to the connection's note, in the user's language, so the canvas shows the request first and the meaning under it. 38a placement is unchanged: pill then note.
- **Every template is rewritten** to this rule, in EN and FR. A review table (template, connection, label, note) is added to this spec's PR for the user to read before merge.
- **The AI** (design agent 23, senior architect 41) follows the same rule: its instructions get the table above, and its review flags a label that is a bare verb as "vague label".

## 2. Choose your stack when you import a template

- **When:** "Use this template" in the gallery opens a second step, **Your stack**, in the same dialog. "Use recommended" skips it in one click, and the last choice is remembered per browser.
- **The choices**, each a segmented row or a small select with icons (48):
  - **Cloud:** AWS / Azure / Google Cloud / Cloud-agnostic (open source, self-hosted or any cloud).
  - **Back-end language:** Node.js (TypeScript) / Go / Java (Spring Boot) / Python / .NET. One language for every service of the template.
  - **Front-end:** React / Next.js / Vue, and for mobile apps iOS / Android / Flutter. Only when the template has clients of that kind.
  - **Data**, only where the template has a real alternative: for example, the URL store as key-value (DynamoDB, Cosmos DB, Firestore or Cassandra, depending on the cloud) or as relational (PostgreSQL in the cloud's managed form).
- **Recommended stack:** each template names one, explained in one line ("Go: small, fast redirect servers" or "Java: the team already runs Spring"). It is the default.
- **Preview:** the template preview on the right of the step updates live: icons and names change in place.

## 3. Slots: how a template declares what can change

- A template marks each replaceable component as a **slot**: `component("urlStore", "nosql-database", [6, 1], { slot: "keyValueStore" })` instead of a fixed `tech`.
- **Slot types** (`lib/starter-templates/stacks.ts`): each maps a cloud to its technology, and a language to its service technology.

  | Slot | AWS | Azure | Google Cloud | Cloud-agnostic |
  | --- | --- | --- | --- | --- |
  | `loadBalancer` | aws-alb | azure-application-gateway | cloud-load-balancing | nginx |
  | `apiGateway` | aws-api-gateway | azure-api-management | kong ¹ | kong |
  | `cdn` | cloudfront | azure-front-door | cloud-cdn | cloudflare |
  | `objectStore` | s3 | azure-blob-storage | gcs | minio |
  | `keyValueStore` | dynamodb | cosmos-db | firestore | cassandra |
  | `relationalStore` | rds (PostgreSQL) | azure-sql | cloud-sql | postgresql |
  | `cache` | elasticache | azure-cache-redis | memorystore | redis |
  | `queue` | sqs | azure-service-bus | google-pubsub | rabbitmq |
  | `stream` | kinesis | azure-event-hubs | google-pubsub | kafka |
  | `serverless` | lambda | azure-functions | cloud-functions | cloudflare-workers |
  | `containers` | ecs-fargate | aks | gke | kubernetes |
  | `secrets` | aws-secrets-manager | azure-key-vault | vault ¹ | vault |
  | `monitoring` | cloudwatch | azure-monitor | prometheus ¹ | prometheus |
  | `auth` | cognito | entra-external-id | auth0 ¹ | auth0 |
  | `service` | the chosen language: nodejs, go, spring-boot, python, dotnet | | | |

  ¹ No Google Cloud entry in the catalog yet, so the cloud-agnostic choice is kept. Google Cloud API Gateway, Secret Manager, Cloud Monitoring and Identity Platform are added with their official icons (48) as part of this spec, and replace these cells.

  The table is code, and `canvas:check` checks that every pair exists in the catalog.
- **Fixed on purpose:** a component can stay fixed when it is the point of the lesson: Kafka in "event-driven", Stripe in "checkout". Its note says why.
- **One template, many stacks:** layouts, zones, scenarios and lessons are written once. Only technologies and the texts that name them change.

## 4. Texts that follow the technology

- **Names:** template texts can use the slot's product name as an argument: "A cache-aside {cache} in front of the store" becomes "A cache-aside Redis…" or "…Azure Cache for Redis…". All template messages go through `localizeTemplate` with these arguments.
- **Dialects:** a scenario message or lesson card that shows a request in a product's own language has variants per **dialect**, not per product:

  | Dialect | Products | Example for "save the mapping" |
  | --- | --- | --- |
  | `sql` | PostgreSQL, RDS, Azure SQL, Cloud SQL, MySQL | `INSERT INTO links (code, long_url) VALUES ('x7Kp2Qa', …)` |
  | `dynamodb` | DynamoDB | `PutItem { code: "x7Kp2Qa", long_url: … }` |
  | `document` | Cosmos DB, Firestore, MongoDB | `upsert links/x7Kp2Qa { long_url: … }` |
  | `wide-column` | Cassandra | `INSERT INTO links (code, long_url) VALUES (…) USING TTL …` |
  | `redis` | Redis, ElastiCache, Azure Cache, Memorystore | `SET url:x7Kp2Qa "https://…" EX 86400` |
  | `queue`, `stream` | per product family | `SendMessage`, `publish ClickRecorded` |

  Messages stay plain strings, with one key per dialect (`hops.5.message.sql`, `hops.5.message.dynamodb`, …), so `i18n:check` keeps working. A missing variant falls back to the template's recommended dialect, and `canvas:check` fails on it.
- **Read at play time, not import time:** stories (47c), play mode (47) and lessons (47a) pick the dialect from the node's current `tech`. A user who imports with DynamoDB, then switches the node to PostgreSQL in the properties panel, sees `INSERT INTO links …` in the next playback. Nothing new is stored.
- **Free-text technologies:** a technology typed by the user, not in the catalog, uses the recommended dialect.

## 5. Recommended stacks (defaults)

Each template gets one coherent default. Labels, scenarios and lessons are rewritten against it.

| Template | Cloud | Language | Note |
| --- | --- | --- | --- |
| URL shortener | AWS | Go | Shorten and redirect APIs are both Go: one codebase, two deployments. |
| Realtime chat | Cloud-agnostic | Go | Gateways hold many sockets. Kafka is fixed. |
| Checkout | AWS | Java (Spring Boot) | All three services in Java. Stripe is fixed. |
| News feed | AWS | Go | Already single-language. |
| Video streaming | AWS | Go | Transcoders stay workers (FFmpeg), named in the note. |
| Rate limiter | Cloud-agnostic | Go | Kong and Redis. |
| Event-driven | AWS | Node.js (TypeScript) | All consumers in Node.js. Kafka is fixed. |
| Monolith | Cloud-agnostic | Node.js (TypeScript) | One app and one PostgreSQL. |

## 6. What stays the same

- Template IDs, element IDs and the import prefix (lessons still find their elements, 47a).
- Diagrams already imported: they keep their technologies and labels. Only new imports use the new texts.
- The gallery, its categories, levels and tags.

## Out of scope

- Changing the stack of a canvas after import in one action ("re-stack"). The user changes technologies one by one in the properties panel, and the texts follow (section 4).
- Several languages in one template on purpose (a "polyglot" choice).
- Stacks for the user's own diagrams. The AI can propose one later.
- Costs per stack.

## Check when done

- `canvas:check`:
  - every slot × cloud × language resolves to a catalog technology that maps to the slot's kind;
  - every template, in every stack combination, instantiates with no overlap and no label at place 3 (38a), EN and FR;
  - every dialect-bound message has every dialect the slot can produce, in EN and FR;
  - the dialect is read from the node's current `tech` (switching DynamoDB to PostgreSQL changes the played message);
  - no template has more than one back-end language in a recommended stack, unless the component is fixed with a reason;
  - label rule: no template connection label is a bare verb. Each starts with an HTTP method, a known operation or an event name in PascalCase or dotted form.
- Headless Chrome, EN and FR, light and dark:
  - the gallery's "Your stack" step for two templates: each choice updates the preview; "Use recommended";
  - the URL shortener imported on AWS + Go, Azure + .NET and Cloud-agnostic + Node.js: icons, names, labels and notes; the story played with the right dialect in each;
  - the remembered choice on the next import.
- The review table of every connection label and note in both languages, sent to the user before merge.

## Review table: connection labels and notes

Every connection of every template, in its recommended stack. Requests are the same in both languages; where a request depends on the store, every variant is listed.

### URL shortener / Raccourcisseur d'URL

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Browser → Load balancer | `POST /api/links · GET /{code}` | creates or opens a short link | crée ou ouvre un lien court |
| Load balancer → Shorten API | `POST /api/links` | creates a short link | crée un lien court |
| Load balancer → Redirect API | `GET /{code}` | opens a link · ≈ 100× more often | ouvre un lien · ≈ 100× plus fréquent |
| Shorten API → ID generator | `ReserveRange` | reserves 1,000 IDs at a time | réserve 1 000 ID à la fois |
| Shorten API → URL store | `INSERT links` / `PutItem links` / `SET links/{code}` | saves code → URL | enregistre code → URL |
| Redirect API → URL cache | `GET url:{code}` | ≈ 1 ms · 95% found here | ≈ 1 ms · 95 % trouvés ici |
| Redirect API → URL store | `SELECT links` / `GetItem links` / `GET links/{code}` | only on a cache miss | seulement si absent du cache |
| Redirect API → Click events | `ClickRecorded` | records the click, no waiting | note le clic, sans attendre |
| Click events → Click analytics | `INSERT clicks` | loads clicks in batches | charge les clics par lots |

### Real-time chat / Messagerie en temps réel

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Mobile app → Load balancer | `GET /ws` | opens a lasting connection | ouvre une connexion durable |
| Web app → Load balancer | `GET /ws` | opens a lasting connection | ouvre une connexion durable |
| Load balancer → WebSocket gateway | `message.send · message.new` | same gateway for each user | même passerelle par utilisateur |
| WebSocket gateway → Presence service | `SendHeartbeat` | every 10 s | toutes les 10 s |
| Presence service → Online status | `SET online:{user} EX 30` | online for 30 s, then expires | en ligne 30 s, puis expire |
| WebSocket gateway → Message service | `SendMessage` | hands the message over | transmet le message |
| Message service → Message store | `INSERT messages` / `PutItem messages` / `ADD messages` | appends to the conversation | ajoute à la conversation |
| Message service → Room events | `MessageSent` | announces it to the room | l'annonce au salon |
| Room events → WebSocket gateway | `MessageSent` | delivers to online members | livre aux membres en ligne |
| Room events → Push worker | `MessageSent` | for members who are offline | pour les membres hors ligne |
| Push worker → Push notifications | `POST /3/device/{token}` | sends a notification | envoie une notification |

### E-commerce checkout / Paiement e-commerce

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Storefront → API gateway | `POST /orders` | places the order, once | passe la commande, une seule fois |
| API gateway → Identity | `POST /sessions/verify` | checks who is calling | vérifie qui appelle |
| API gateway → Order service | `CreateOrder` | with an idempotency key | avec une clé d'idempotence |
| Order service → Orders | `INSERT orders` | saved as PENDING | enregistrée en PENDING |
| Order service → Saga commands | `ReserveStock · ChargeCard` | queues the next two steps | met en file les deux étapes |
| Saga commands → Payment service | `ChargeCard` | asks to charge the card | demande de débiter la carte |
| Saga commands → Inventory service | `ReserveStock` | asks to hold the items | demande de réserver les articles |
| Payment service → Payments | `POST /v1/payment_intents` | charges the card · ≈ 300 ms | débite la carte · ≈ 300 ms |
| Inventory service → Stock | `UPDATE stock` | holds the items | bloque les articles |
| Payment service → Order events | `PaymentSucceeded` | announces the payment | annonce le paiement |
| Inventory service → Order events | `StockReserved` | announces the items are held | annonce que le stock est réservé |
| Order events → Order service | `PaymentSucceeded` | and StockReserved: confirms the order | et StockReserved : confirme la commande |

### News feed / Fil d'actualité

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Mobile app → API gateway | `POST /posts · GET /feed` | publishes or opens the feed | publie ou ouvre le fil |
| API gateway → Post service | `CreatePost` | creates a post | crée une publication |
| API gateway → Feed service | `GetFeed` | reads the feed | lit le fil |
| Post service → Posts | `INSERT posts` / `PutItem posts` / `SET posts/{id}` | saves the post | enregistre la publication |
| Post service → New posts | `PostCreated` | announces the post | annonce la publication |
| New posts → Fan-out workers | `PostCreated` | picked up in the background | traité en arrière-plan |
| Fan-out workers → Social graph | `SELECT follows` | who follows the author? | qui suit l'auteur ? |
| Fan-out workers → Timeline cache | `LPUSH timeline:{user}` | skipped for celebrities | sauf pour les célébrités |
| Feed service → Timeline cache | `LRANGE timeline:{user}` | 50 post IDs · ≈ 5 ms | 50 ID de publications · ≈ 5 ms |
| Feed service → Post cache | `MGET post:{id}` | the posts, and celebrities' posts | publications, et celles des célébrités |

### Video upload and streaming / Envoi et streaming vidéo

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Creator studio → Upload API | `POST /videos` | asks for an upload URL | demande une URL d'envoi |
| Creator studio → Raw uploads | `PUT /raw/{id}.mp4` | signed URL, sent in parts | URL signée, envoi par morceaux |
| Upload API → Video metadata | `INSERT videos` | creates the video record | crée la fiche vidéo |
| Raw uploads → Transcoding jobs | `ObjectCreated` | queues a job on each upload | une tâche à chaque envoi |
| Transcoding jobs → Transcoders | `TranscodeVideo` | one job per video | une tâche par vidéo |
| Transcoders → Video segments | `PUT /{id}/720p/seg_{n}.ts` | segments in 5 qualities | segments en 5 qualités |
| Transcoders → Video metadata | `UPDATE videos` | marks the video ready | marque la vidéo prête |
| Viewer app → Video API | `GET /videos/{id}` | gets the video page | récupère la page vidéo |
| Video API → Video metadata | `SELECT videos` | reads title, status, qualities | lit titre, statut, qualités |
| Viewer app → CDN | `GET /{id}/720p/seg_{n}.ts` | 2 s at a time, quality adapts | 2 s à la fois, qualité adaptée |
| CDN → Video segments | `GET /{id}/720p/seg_{n}.ts` | only on a cache miss | seulement si absent du cache |

### Rate limiter / Limiteur de débit

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| API clients → Load balancer | `GET /v1/* · POST /v1/*` | 429 when over the limit | 429 au-delà de la limite |
| Load balancer → API gateway | `GET /v1/* · POST /v1/*` | to any gateway | vers n'importe quelle passerelle |
| API gateway → Token buckets | `EVAL take_token` | one atomic step · ≈ 1 ms | une étape atomique · ≈ 1 ms |
| API gateway → Limit rules | `GET /limits/{key}` | limits per plan, cached 60 s | limites par offre, en cache 60 s |
| API gateway → Orders service | `ListOrders · CreateOrder` | allowed calls only | appels autorisés seulement |
| API gateway → Users service | `GetUser · UpdateUser` | allowed calls only | appels autorisés seulement |
| Metrics → API gateway | `GET /metrics` | counts the 429s, every 15 s | compte les 429, toutes les 15 s |

### Event-driven microservices / Microservices orientés événements

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Web app → API gateway | `POST /orders` | places an order | passe une commande |
| API gateway → Order service | `CreateOrder` | hands the order over | transmet la commande |
| Order service → Orders + outbox | `INSERT orders · INSERT outbox` | in one transaction | dans une seule transaction |
| Order service → Order events | `OrderPlaced` | relayed from the outbox | relayé depuis l'outbox |
| Order events → Billing | `OrderPlaced` | issues the invoice | émet la facture |
| Order events → Shipping | `OrderPlaced` | prepares the parcel | prépare le colis |
| Order events → Email worker | `OrderPlaced` | writes the receipt | rédige le reçu |
| Shipping → Shipments | `INSERT shipments` / `PutItem shipments` / `SET shipments/{id}` | creates the shipment | crée l'expédition |
| Email worker → Email | `POST /v3/mail/send` | sends the receipt | envoie le reçu |
| Email worker → Dead-letter queue | `OrderPlaced` | set aside after 5 failures | mis de côté après 5 échecs |

### Monolith to start / Monolithe pour démarrer

| From → to | Request | Note (EN) | Note (FR) |
| --- | --- | --- | --- |
| Browser → Web app | `GET /* · POST /api/*` | loads pages, saves changes | charge les pages, enregistre |
| Web app → Database | `SELECT tasks · UPDATE tasks` | over pooled connections | par un pool de connexions |
