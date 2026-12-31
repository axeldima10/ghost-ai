import { isComponentNode, isNoteNode, isTextNode, isZoneNode } from "@/lib/canvas-nodes"
import { readHierarchy } from "@/lib/canvas-zones"
import { edgeProtocolName } from "@/lib/edge-protocols"
import type { Locale } from "@/lib/i18n/config"
import { nodeColorOf } from "@/lib/node-colors"
import { isComponentKind } from "@/lib/node-details"
import { componentKindName } from "@/lib/system-components"
import { technologyName } from "@/lib/technologies"
import type {
  CanvasEdge,
  CanvasNode,
  ComponentNode,
  NoteTone,
  ZoneKind,
  ZoneNode,
} from "@/types/canvas"
import type { AiChatMessage } from "@/types/tasks"

/** What each `##` section covers, in order (the headings are per language). */
const SECTION_CONTENTS = [
  "a short overview of the system, its purpose and its scale",
  "### Functional requirements (what the system must do, and what it deliberately does not) and ### Non-functional requirements (latency, throughput, availability, durability, security) with the numbers stated on the canvas or in the chat, or the assumed ones marked as assumptions",
  "how the components fit together, zone by zone (regions, networks, subnets, tiers, trust boundaries): what runs where and what may reach what; components outside any zone are described together",
  "one ### subsection per component: its role, its technology, how it scales and how it fails (failure mode and what happens to the rest of the system)",
  "the main flows as numbered steps, one step per labeled connection (who calls whom, with which protocol and flow, doing what, and any figure in its note)",
  "entities, their key fields, storage choices, partitioning and retention",
  "public APIs, events and third-party integrations",
  "the consistency model of each data store (strong, eventual, read-your-writes), replication, and the caching strategy (what is cached, where, TTLs, invalidation)",
  "the design decisions taken and the trade-offs accepted, each with its reason",
  "the risks and how each is mitigated",
  "what is still undecided",
] as const

/** One string per entry of tuple `T` (a homomorphic mapping keeps the tuple). */
type StringsFor<T extends readonly unknown[]> = { readonly [K in keyof T]: string }

/** One heading per entry of `SECTION_CONTENTS`. */
type SectionHeadings = StringsFor<typeof SECTION_CONTENTS>

/**
 * The spec's `##` section headings, per language, in the order of
 * `SECTION_CONTENTS`. The model writes them exactly as listed.
 */
export const SPEC_SECTIONS: Record<Locale, SectionHeadings> = {
  en: [
    "Overview",
    "Requirements",
    "Architecture by zone",
    "Components",
    "Data flows",
    "Data model",
    "APIs",
    "Consistency and caching",
    "Decisions and trade-offs",
    "Risks",
    "Open questions",
  ],
  fr: [
    "Présentation",
    "Exigences",
    "Architecture par zone",
    "Composants",
    "Flux de données",
    "Modèle de données",
    "API",
    "Cohérence et cache",
    "Décisions et compromis",
    "Risques",
    "Questions ouvertes",
  ],
}

const LANGUAGE_RULES: Record<Locale, string> = {
  en: "Write the whole spec in English.",
  fr: "Write the whole spec in French (français): title, headings (the ### requirement headings as « Exigences fonctionnelles » and « Exigences non fonctionnelles »), prose, tables and diagram labels, with correct French spelling and accents. Keep the names engineers use untranslated: component names exactly as on the canvas, product and technology names (PostgreSQL, Redis, Kafka), protocols and standard terms French engineers say in English (load balancer, API gateway, cache, CDN, worker, backend).",
}

/** System instructions for spec generation, writing in `locale`. */
export function specInstructions(locale: Locale): string {
  const sections = SPEC_SECTIONS[locale]
    .map((heading, index) => `${index + 2}. ## ${heading}: ${SECTION_CONTENTS[index]}`)
    .join("\n")

  return `You are Ghost AI, a senior software architect. Write a technical specification in Markdown for the system shown on a team's architecture canvas, using the team's chat for requirements and decisions.

How to read the canvas: most components state what they are ("kind", e.g. cache, load balancer, message queue), often the technology implementing them ("tech", e.g. Redis, Kafka, PostgreSQL) and sometimes one line of detail ("detail", e.g. TTL 10 s). Trust these first. Only components without a kind are plain shapes; guess their role from the shape: pill = service, API, worker or process; rectangle = component, UI, client or app; cylinder = database, cache or storage; queue (horizontal cylinder) = message queue or stream; hexagon = external system or network boundary (gateway, load balancer); diamond = decision or router; circle = event, actor or endpoint. Zones are boundaries showing where components run: a region, an availability zone, a VPC, a public or private subnet, a cluster, a tier, a trust boundary or a plain group; zones can sit inside zones, and each component lists the zones it is in, innermost first. Notes are the team's own annotations: a decision, a trade-off, a risk or a plain remark. Free texts are titles or captions on the canvas. Connections point in the direction of the main data or request flow. Each may state its flow (sync = request waiting for a response, async = fire and forget, stream = continuous events, replication = data copied between stores, dependency = uses or depends on), its protocol (e.g. gRPC, Kafka), its action (the label, e.g. "writes orders") and a note (e.g. ≈ 12 ms, only on a miss); "two-way" marks request/response. Older connections may only have a label naming the protocol or action.

Structure the spec as follows, writing each ## heading exactly as given here:
1. # A title naming the system
${sections}

Rules:
- ${LANGUAGE_RULES[locale]}
- Base every statement on the canvas and the chat. Where they leave something undecided, state a sensible assumption and mark it as an assumption, or list it under open questions. Do not invent product requirements.
- Use the component names exactly as they appear on the canvas. Name each component's kind and technology where you describe it (for example "Session Cache, a Redis cache").
- Describe where components run from the zones (for example "the API runs in the private subnet of the eu-west VPC"); public subnets and trust boundaries matter for security.
- Every decision note and every trade-off note goes under the decisions and trade-offs section, every risk note under the risks section, in your words but keeping their meaning. A remark that states assumptions (it often starts with "Assumed:" or "Hypothèse :") gives the numbers for the non-functional requirements, still marked as assumptions. When there are no decision, trade-off or risk notes, write what the canvas and chat imply, marked as assumptions.
- In the data flows, follow the connections in order from the client: cite each labeled connection once, with its protocol and flow (sync, async, stream, replication), so a reader can trace every request.
- Prefer concise prose, bullet lists and tables. A Mermaid diagram is allowed in a fenced \`mermaid\` block.
- Reply with the Markdown document only: no preamble, no closing remarks, and do not wrap the whole document in a code fence.`
}

const SHAPE_KIND: Record<ComponentNode["data"]["shape"], string> = {
  pill: "service/process",
  rectangle: "component/client",
  cylinder: "data store",
  hexagon: "external system/boundary",
  diamond: "decision/router",
  circle: "event/actor",
  queue: "queue/stream",
}

/** English names of zone kinds, for the prompt. */
const ZONE_KIND_NAMES: Record<ZoneKind, string> = {
  region: "region",
  "availability-zone": "availability zone",
  vpc: "VPC",
  "subnet-public": "public subnet",
  "subnet-private": "private subnet",
  cluster: "cluster",
  tier: "tier",
  "trust-boundary": "trust boundary",
  group: "group",
}

/** English names of note tones, for the prompt. */
const NOTE_TONE_NAMES: Record<NoteTone, string> = {
  info: "remark",
  tradeoff: "trade-off",
  risk: "risk",
  decision: "decision",
}

/** A one-line, quoted text (notes and titles may span lines). */
function quoted(text: string): string {
  return `"${text.replace(/\s+/g, " ").trim()}"`
}

/** The name a zone goes by: its title, else its kind (the ID keeps it unique). */
function zoneName(zone: ZoneNode): string {
  const label = zone.data.label.replace(/\s+/g, " ").trim()
  return label
    ? `"${label}" (${ZONE_KIND_NAMES[zone.data.zoneKind]})`
    : `unnamed ${ZONE_KIND_NAMES[zone.data.zoneKind]} "${zone.id}"`
}

/**
 * The name a component goes by: its label; else, for a component with a
 * kind, the kind's name as shown on the canvas (the ID keeps it unique).
 */
function nodeName(node: ComponentNode): string {
  const label = node.data.label.replace(/\s+/g, " ").trim()
  if (label) return `"${label}"`
  if (isComponentKind(node.data.kind)) {
    return `"${componentKindName(node.data.kind)}" (unnamed, id "${node.id}")`
  }
  return `(unlabeled ${node.data.shape} "${node.id}")`
}

/**
 * What a component is: its kind, technology and detail when set; otherwise
 * the role guessed from its shape.
 */
function nodeRole(node: ComponentNode): string {
  const { kind, tech, description } = node.data
  const parts = isComponentKind(kind)
    ? [`kind: ${componentKindName(kind)}`]
    : [`plain ${node.data.shape}, likely ${SHAPE_KIND[node.data.shape]}`]
  if (tech) parts.push(`tech: ${technologyName(tech)}`)
  if (description) parts.push(`detail: ${description}`)
  return parts.join("; ")
}

/**
 * A connection's details for the prompt: ` (sync; gRPC; charge card; note:
 * ≈ 12 ms)`, or "" when it has none. Only what the edge states: no flow is
 * guessed for older edges.
 */
function describeConnection(edge: CanvasEdge): string {
  const data = edge.data
  if (!data) return ""
  const heads = data.arrowheads
  const parts = [
    ...(data.flow ? [data.flow] : []),
    ...(heads && heads.start !== "none" && heads.end !== "none" ? ["two-way"] : []),
    ...(data.protocol ? [edgeProtocolName(data.protocol)] : []),
    ...(data.label.trim() ? [data.label.trim()] : []),
    ...(data.note ? [`note: ${data.note}`] : []),
  ]
  return parts.length > 0 ? ` (${parts.join("; ")})` : ""
}

/**
 * The canvas as text: components with their kind, technology and detail (or
 * their shape's role when they have no kind) and the zones they run in,
 * then the zones with what they hold, the notes by tone, free texts, and
 * connections by name. Sections without items are left out, except
 * components and connections.
 */
export function describeCanvasForSpec(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): string {
  if (nodes.length === 0) return "The canvas is empty."
  const { parents } = readHierarchy(nodes)
  const components = nodes.filter(isComponentNode)
  const zones = nodes.filter(isZoneNode)
  const notes = nodes.filter(isNoteNode).filter((note) => note.data.text.trim())
  const texts = nodes.filter(isTextNode).filter((text) => text.data.text.trim())
  const zonesById = new Map(zones.map((zone) => [zone.id, zone]))
  const names = new Map<string, string>([
    ...components.map((node): [string, string] => [node.id, nodeName(node)]),
    ...zones.map((zone): [string, string] => [zone.id, zoneName(zone)]),
  ])

  /** The zones a node is in, innermost first. */
  function zonePath(id: string): ZoneNode[] {
    const path: ZoneNode[] = []
    let parent = parents.get(id)
    while (parent) {
      const zone = zonesById.get(parent)
      if (!zone) break
      path.push(zone)
      parent = parents.get(parent)
    }
    return path
  }
  const where = (id: string) => {
    const path = zonePath(id)
    return path.length > 0 ? `; in ${path.map(zoneName).join(" › ")}` : ""
  }

  const nodeLines = components.map(
    (node) =>
      `- ${nodeName(node)}: ${nodeRole(node)} (${node.data.shape}, ${nodeColorOf(node.data.color)})${where(node.id)}`,
  )
  const zoneLines = zones.map((zone) => {
    const inside = nodes
      .filter((node) => parents.get(node.id) === zone.id && names.has(node.id))
      .map((node) => names.get(node.id))
    const outer = zonePath(zone.id)[0]
    return `- ${zoneName(zone)}${outer ? `, inside ${zoneName(outer)}` : ""}: ${inside.length > 0 ? `holds ${inside.join(", ")}` : "empty"}`
  })
  const noteLines = notes.map(
    (note) => `- ${NOTE_TONE_NAMES[note.data.tone]}: ${quoted(note.data.text)}${where(note.id)}`,
  )
  const textLines = texts.map((text) => `- ${quoted(text.data.text)}`)
  const edgeLines = edges.map((edge) => {
    const from = names.get(edge.source) ?? `"${edge.source}"`
    const to = names.get(edge.target) ?? `"${edge.target}"`
    return `- ${from} → ${to}${describeConnection(edge)}`
  })
  return [
    `Components (${components.length}):`,
    ...(nodeLines.length > 0 ? nodeLines : ["- none"]),
    ...(zoneLines.length > 0 ? [`Zones (${zones.length}):`, ...zoneLines] : []),
    ...(noteLines.length > 0 ? [`Notes (${notes.length}):`, ...noteLines] : []),
    ...(textLines.length > 0 ? [`Free texts (${texts.length}):`, ...textLines] : []),
    `Connections (${edges.length}):`,
    ...(edgeLines.length > 0 ? edgeLines : ["- none"]),
  ].join("\n")
}

/** The chat as a transcript, oldest first. */
export function describeChatForSpec(chatHistory: readonly AiChatMessage[]): string {
  if (chatHistory.length === 0) return "No chat messages."
  return [...chatHistory]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((message) => {
      const who =
        message.role === "assistant" ? "Ghost AI" : message.sender.name
      return `[${new Date(message.timestamp).toISOString()}] ${who}: ${message.content}`
    })
    .join("\n")
}

/**
 * The user message: canvas plus chat, and the components' low-level
 * designs when there are some (spec 53): the data model and API sections
 * then follow them.
 */
export function specPrompt(canvasDescription: string, chatTranscript: string, designs: string | null = null): string {
  const designBlock = designs
    ? `\n\nLow-level designs of the components (their contracts):\n${designs}\n\nThe data model and API sections follow these designs: their entities, fields, keys, endpoints and events, by the names the designs give, and they say which components have no design yet. When some designs are marked out of date, the overview says so.`
    : ""
  return `Architecture canvas:\n${canvasDescription}\n\nTeam chat:\n${chatTranscript}${designBlock}\n\nWrite the technical specification.`
}
