Read `AGENTS.md`, `context/feature-specs/37-system-component-catalog.md`, `context/feature-specs/37a-brand-logos-and-icon-display.md` and `context/ui-context.md` before starting.

# 48: Component icons (a real architecture icon set)

Asked by the user on 2026-12-08. They don't like the component icons. They want them to look like the icon libraries people import into Excalidraw, and like the ArchKit Chrome extension they pointed to.

## Why

Today a component shows either:

- the kind's Lucide icon: a thin, one-color line icon, the same style as the app's buttons, so a database looks like a toolbar button;
- or, when a technology is set, its `simple-icons` logo: one flat shape in a single color. Many products have none (27 of the 85 technologies: every AWS service, Kafka, Cassandra, Java, Android, Vue, OpenAI…), so those show only their name.

Architecture diagrams people admire (ByteByteGo, AWS reference architectures, the Excalidraw libraries) use **illustrated icons**: filled, two-tone, recognizable at a glance, and real logos in their real colors. That is what this spec delivers, in three layers.

## Sources checked (2026-12-08)

| Source | License | What it allows | Used for |
| --- | --- | --- | --- |
| Our own drawings | ours | everything | the 36 kind icons (part 1) |
| SVG Logos (`gilbarbara/logos`, also Iconify `logos`) | CC0-1.0 | free use; brands stay their owners' ("All logos appearing on the site are the property of their respective owners") | full-color technology logos (part 2) |
| `simple-icons` (current) | CC0-1.0 (some icons carry their own license, already filtered by `canvas:check`) | free use; "seek the correct permissions" per brand | fallback when SVG Logos has no logo |
| Azure Architecture Icons (V25, Nov 2026) | Microsoft terms | "use of these icons in architectural diagrams, training materials, or documentation"; copy and distribute "only for the permitted use"; don't crop, flip, rotate, distort; don't use them for your own product | Azure services (part 3) |
| AWS Architecture Icons (Jul 2026 package) | AWS terms | "use these toolkits and assets to create architecture diagrams"; bundling in a third-party tool is not addressed | AWS services (part 3, see the decision below) |
| Google Cloud icons | Google terms (page not readable by our tools) | Google's decks: the logos "may be used freely and without permission to accurately reference Google's technology", for instance in architecture diagrams | Google Cloud services (part 3) |
| devicon (MIT), lobe-icons (MIT, AI brands) | MIT | free use, brand policies apply | not needed if SVG Logos covers the catalog; lobe-icons is the fallback for AI providers (OpenAI, Anthropic, Gemini) |

The Excalidraw library directory is MIT, but its libraries are mostly redrawn copies of the vendors' icons. We take nothing from it: we draw our own kind icons and use first-party sources for logos.

The ArchKit extension (v1.0, about 4 users) has no license and no source. It gives no icon count and names no diagramming tool, so it is a style reference only.

## Decision needed before part 3

Bundling the official AWS icons inside Ghost AI is not explicitly covered by AWS's page. It only allows using them "to create architecture diagrams". draw.io, Excalidraw libraries, Lucidchart and Figma kits all ship them, and Ghost AI uses them for exactly that.

Options for the user:

- **A. Ship parts 1 to 3** under the diagram-use permission, like those tools: icons used unmodified and always next to the service's name.
- **B. Ship parts 1 and 2 now**, and part 3 after a legal check. AWS services then keep their name and the kind's new icon.

## 1. Kind icons: our own illustrated set

One icon per component kind (36), drawn for Ghost AI:

- **Grid:** 48 × 48 viewBox, 3 px safe margin, 3-unit strokes (about 1 px at 16 px), round caps and joins, no text inside icons.
- **Two tones** from the node's palette:
  - outline and details in the palette's stroke color (`--node-{color}-stroke`);
  - main surfaces in that color at 22% over the fill;
  - one small highlight in the page color (a light shine, a status dot).

  Recolored with the node, so it always matches its node. The palette colors already meet the 3:1 contrast requirement for graphics.
- **Style:** solid volumes with a slight 3/4 view for storage (cylinders), flat front view for everything else. Corners 4 px. No gradients, no shadows, so they print and export cleanly.

| Category | Kind | Motif |
| --- | --- | --- |
| Clients | web-app | browser window, address bar with three dots, a layout block |
| | mobile-app | phone with notch and two content rows |
| | desktop-app | monitor on a stand, window inside |
| | user | head and shoulders bust in a circle |
| | admin | bust with a small gear badge |
| Edge | dns | globe with a signpost arrow |
| | cdn | globe with three connected edge nodes around it |
| | load-balancer | one block splitting into three arrows |
| | api-gateway | arch / gate with arrows passing through |
| | reverse-proxy | block with two opposite arrows |
| | firewall | brick wall with a flame |
| | vpn | tunnel with a lock |
| Compute | service | server: two stacked rack units with status lights |
| | function | lambda-like λ in a rounded tile (generic, not the AWS mark) |
| | worker | gear with a running arrow |
| | cron-job | calendar page with a clock |
| | container | shipping container, ribbed |
| Data | sql-database | stacked cylinder, three discs |
| | nosql-database | cylinder with `{ }` on the front |
| | cache | cylinder with a lightning bolt |
| | search-index | cylinder with a magnifier |
| | object-storage | bucket with a file sticking out |
| | data-warehouse | cylinder with a small bar chart |
| | file-system | hard drive with a folder tab |
| Messaging | message-queue | horizontal tube holding three message blocks |
| | event-stream | tube with flowing wave lines |
| | pubsub-topic | broadcast tower with waves |
| | webhook | hook arrow into a plug |
| Platform | auth-provider | shield with a key |
| | secrets-manager | vault door |
| | monitoring | dashboard with a gauge and a line chart |
| | logging | scroll with lines |
| | feature-flags | toggle switch with a flag |
| External | third-party-api | plug with a cloud |
| | payment-provider | credit card |
| | messaging-provider | envelope with a chat bubble |

- **Implementation:** one React component per icon in `components/editor/kind-icons/`, hand-written SVG (no new package). The paths use `currentColor` for the outline and CSS variables for the tones, so a node's color sets them.
- **Sketch style:** the same icons drawn as outlines only (no tone fill), in the node's text color, to match the hand-drawn look.
- **Where they show:** canvas nodes (shape and Icon display), the library panel, the properties panel, the command palette, and through the canvas also the image export and the videos.
- **Unchanged:** Lucide stays the icon set for the interface (buttons, menus, zone tags, note headers).

## 2. Technology logos in full color

- **Source:** each technology gets its logo from SVG Logos (CC0) when it has one: the square "icon" variant, not the wordmark. Otherwise it falls back to `simple-icons` as today. Expected result: most of the 27 technologies without a logo get one (Kafka, Cassandra, Java, Android, Vue…). AI providers fall back to lobe-icons (MIT) if SVG Logos lacks them.
- **Clean style:** the logo is drawn in its own colors, as published, never recolored.
  - On the dark theme, a logo that is too dark to read (contrast below 3:1 against the node fill, measured on its main color) sits on a small light badge. The badge is a 4 px rounded square in `--logo-badge` (transparent in light, `#e9ecf1` in dark: `--bg-elevated` is dark in the dark theme), about 10% larger than the logo.
  - Single-color logos keep today's theme-adjusted brand color (spec 37a).
- **Sketch style:** the logo is drawn monochrome in the node's text color, as today: full color does not fit a hand-drawn sketch.
- **Bundling:** a script copies only the catalog's logos out of the package into a generated file, so the whole set is never bundled.
  - It prefixes the SVG IDs per logo (gradients, clip paths), so two logos on one canvas never clash.
  - It keeps the license of each logo next to it.
- **Nominative use:** the logo identifies the product, always next to its name, and never implies endorsement (as today).

## 3. Cloud services with their official icons

- **Scope:** the catalog's cloud services, plus a short list of common ones, each with its official icon.
  - **AWS:** Route 53, CloudFront, ALB, API Gateway, Lambda, ECS / Fargate, DynamoDB, RDS, ElastiCache, S3, SQS, SNS, Kinesis, Cognito, Secrets Manager, CloudWatch.
  - **Azure:** Front Door, Application Gateway, API Management, App Service, Functions, AKS, Cosmos DB, SQL Database, Cache for Redis, Blob Storage, Service Bus, Event Hubs, Entra External ID, Key Vault, Monitor.
  - **Google Cloud:** Cloud CDN, Cloud Load Balancing, Cloud Run, Cloud Functions, GKE, Firestore, Cloud SQL, Memorystore, Cloud Storage, BigQuery, Pub/Sub.

  New entries go into `lib/technologies.ts` with their kind, a `provider` (`aws` | `azure` | `gcp`) and aliases ("cosmos", "gke"…).
- **Display:** the official icon, unmodified (no recolor, crop, flip, rotation or distortion), in both canvas styles and both themes. On the dark theme it sits on the light badge of part 2 when it needs it.
- **Name:** always shown next to the icon. Azure recommends it, and the node layout already does it.
- **Library panel:** a "Cloud" filter (All / AWS / Azure / Google Cloud) on the technologies. Searching "aws", "azure" or "gcp" lists a provider's services.
- **Versions and terms:** the files are copied from the vendors' current packages by a script, which records the source, version and terms link of each icon in the generated file. A `THIRD_PARTY_NOTICES.md` lists the sets, their terms and the permitted use.

## Data

Nothing changes in what is saved:

- a node stores its `kind` and `tech` as today, and the icon is looked up from them;
- old diagrams get the new icons automatically;
- new cloud technologies are new `tech` IDs, so older clients show them as free text.

## Checks when done

- `canvas:check`:
  - every kind has an icon;
  - every technology has an icon source and an allowed license (CC0, MIT, or the vendor's architecture-icon terms for cloud services);
  - generated SVG IDs are unique across all icons;
  - every dark-theme logo is readable, either directly or on its badge (3:1);
  - the new technologies map to existing kinds and their aliases are found by the library search;
  - old diagrams load unchanged.
- **Headless Chrome**, EN and FR, light and dark, Clean and Sketch:
  - the eight templates;
  - a test canvas with every kind and every technology, in shape and Icon display;
  - the library panel with the Cloud filter;
  - an image export and a short video of a template, to check the icons there.
- **Bundle:** the editor's JavaScript grows by less than 150 KB gzip. Icons are inline SVG, with no runtime fetch.

## Out of scope

- Drawing icons by hand on the canvas, or importing an Excalidraw library file (could come later).
- Other clouds (Oracle, IBM, Alibaba) and on-premises vendor icons.
- Changing the interface icons (Lucide stays).
- The AI choosing technologies differently; it just gets the new IDs in its catalog prompt.
