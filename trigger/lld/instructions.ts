import { edgeProtocolName } from "@/lib/edge-protocols"
import type { Locale } from "@/lib/i18n/config"
import { neighboursOf, type LldCanvas, type LldComponent } from "@/lib/lld/canvas"
import type { DesignContracts } from "@/lib/lld/references"
import {
  FIELD_BASE_TYPES,
  LLD_LIMITS,
  type ComponentDesignDoc,
  type DesignFlowSet,
  type DesignType,
} from "@/lib/lld/schema"
import { dialectOf } from "@/lib/starter-templates/stacks"
import { technologyName } from "@/lib/technologies"
import type { CanvasEdge } from "@/types/canvas"

// Prompts of low-level design runs (spec 53): one contracts call (several
// components), one call per component, one flows call. Designs are
// proposals: every name follows from the canvas and the other designs,
// numbers nobody gave are assumptions, business choices are open questions.

/** The inputs every call reads, already described as text. */
export interface LldSources {
  projectName: string
  /** `describeCanvasForSpec` output. */
  canvas: string
  /** `describeChatForSpec` output. */
  chat: string
  /** The latest technical spec, or null. */
  latestSpec: string | null
  /** The latest build pack's stack answer (the preferred stack), or null. */
  stack: string | null
}

const MAX_SPEC_CHARACTERS = 20_000

/** Most characters of other designs given to one call. */
const MAX_DESIGN_CONTEXT_CHARACTERS = 60_000

const LANGUAGE: Record<Locale, string> = {
  en: "English",
  fr: "French (français, with correct spelling and accents)",
}

const TYPE_BRIEFS: Record<DesignType, string> = {
  service: `A service design: its responsibilities; its endpoints (method, path, who may call it, request and response fields, status codes, error cases, how retries are made safe); the events it consumes and publishes (by the topic's component ID and the event name the topic carries); its calls to other components (target component ID and the target's endpoint exactly as the target defines it, or the operation name for an integration); its data access (store component ID, the entity, cache key pattern or storage path exactly as the store defines it, read or write, access pattern); its trigger or schedule when it is a worker or a cron job; how it scales and how it fails. A gRPC call is method "RPC" with the RPC name as path; a WebSocket is "WS".`,
  data: `A data store design: its entities (fields with type, required and notes; primary key; indexes; relations), the access patterns (which component runs which query, how often), the cache keys for a cache (pattern, value, TTL, invalidation), the storage paths for object storage or a file system, and retention. Follow the store's technology: tables, columns and indexes for SQL; partition and sort keys, items and secondary indexes for DynamoDB; collections and documents for document stores; partition and clustering keys for wide-column stores; key patterns and values for caches; index mappings for search indexes; prefixes and objects for object storage.`,
  messaging: `A messaging design: the messages or events it carries (name, fields, producer and consumer component IDs, ordering or partition key), the delivery guarantee, retries and dead-letter handling. Follow the technology (Kafka topics and partitions, SQS queues, Pub/Sub topics and subscriptions…).`,
  edge: `An edge design: the routing rules (what is matched → the component ID it goes to), health checks, TLS, caching rules and limits (rate limits, body sizes, timeouts only when given).`,
  client: `A client design: the main screens or actions, the calls each one makes (target component ID and the endpoint exactly as the target defines it), and the local state worth knowing (offline data, caches, stored tokens).`,
  integration: `An integration design: the operations of the external service that are used (name, purpose, which component IDs use them), how the system authenticates, limits and quotas, failure handling, and the callbacks (webhooks) back into the system (target component ID and endpoint). Secrets are listed by name only, never a value.`,
}

const DIALECT_NOTES: Record<string, string> = {
  sql: "a SQL database: design tables with columns, primary keys and indexes",
  dynamodb: "DynamoDB: design items with a partition key and a sort key, and global secondary indexes; no joins",
  document: "a document database: design collections of documents, with embedded or referenced data",
  "wide-column": "a wide-column store: design tables by query, with partition and clustering keys",
}

/** The rules every call follows. */
function designRules(locale: Locale): string {
  return `Rules:
- Design from the canvas, the team's chat, the latest technical spec and the preferred stack. Keep every technology exactly as the canvas says (a PostgreSQL store gets SQL tables, a DynamoDB one keys and items, a Redis cache key patterns). Do not add components, technologies or requirements nobody stated.
- Refer to components by their canvas ID (the IDs in the component list), never by a name you invent.
- Names that other designs define (entities, cache keys, events, endpoints) are reused exactly, character for character: take them from the shared contracts and the neighbours' designs. If you need something a neighbour does not offer, still name it as you need it: it will be reported as an inconsistency for the team, never fixed silently.
- Identifiers (paths, field names, entity, event and message names) are in English. Summaries, notes, purposes, assumptions and open questions are written in ${LANGUAGE[locale]}.
- Field types use only: ${FIELD_BASE_TYPES.join(", ")}, enum(a|b|c), list<type>, ref<Entity>.
- Numbers the user did not give (volumes, rates, sizes, TTLs, limits) go in "assumptions", each with its value and why. Business choices the inputs leave open (pricing, retention policy, who may see what) go in "openQuestions", never guessed.
- Be concise: every text at most ${LLD_LIMITS.text} characters; at most ${LLD_LIMITS.endpoints} endpoints, ${LLD_LIMITS.entities} entities, ${LLD_LIMITS.fieldsPerEntity} fields per entity, ${LLD_LIMITS.messages} messages, ${LLD_LIMITS.routes} routing rules. Leave a list empty rather than padding it, and a text empty when it does not apply.`
}

/** The shared inputs block. */
function describeSources(sources: LldSources): string {
  const spec = sources.latestSpec
    ? sources.latestSpec.length > MAX_SPEC_CHARACTERS
      ? `${sources.latestSpec.slice(0, MAX_SPEC_CHARACTERS)}\n[… cut]`
      : sources.latestSpec
    : "(no technical spec has been generated yet)"
  return `Project name: ${sources.projectName}

Preferred stack: ${sources.stack ?? "(not given)"}

Architecture canvas:
${sources.canvas}

Team chat:
${sources.chat}

Latest technical spec:
${spec}`
}

function componentLine(component: LldComponent): string {
  const tech = component.tech ? `, ${technologyName(component.tech)}` : ""
  const type = component.designType ? ` [${component.designType}]` : " [no design: a person or a plain shape]"
  return `- ${component.id}: ${component.name} (${component.kind ?? "plain shape"}${tech})${type}`
}

/** Every component with its ID, kind, technology and design type. */
export function describeComponents(canvas: LldCanvas): string {
  const lines = [...canvas.components.values()].map(componentLine)
  return lines.length > 0 ? lines.join("\n") : "- none"
}

function describeContracts(contracts: DesignContracts | null): string {
  if (!contracts) return "(none: this run designs one component; reuse the neighbours' names)"
  if (contracts.entities.length + contracts.events.length + contracts.endpoints.length === 0) return "(none)"
  return JSON.stringify(contracts, null, 1)
}

/** Designs as compact JSON, within a character budget. */
function describeDesigns(designs: readonly ComponentDesignDoc[], budget = MAX_DESIGN_CONTEXT_CHARACTERS): string {
  if (designs.length === 0) return "(none yet)"
  let left = budget
  return designs
    .map((design) => {
      const json = JSON.stringify({ nodeId: design.nodeId, name: design.name, designType: design.designType, content: design.content })
      if (json.length > left) return `- ${design.nodeId} (${design.name}): designed, not repeated here`
      left -= json.length
      return json
    })
    .join("\n")
}

function describeConnectionsOf(canvas: LldCanvas, edges: readonly CanvasEdge[], id: string): string {
  const lines = edges
    .filter((edge) => edge.source === id || edge.target === id)
    .map((edge) => {
      const out = edge.source === id
      const other = out ? edge.target : edge.source
      const name = canvas.components.get(other)?.name ?? other
      const details = [
        edge.data?.flow,
        edge.data?.protocol ? edgeProtocolName(edge.data.protocol) : undefined,
        edge.data?.label?.trim() ? `"${edge.data.label.trim()}"` : undefined,
        edge.data?.note ? `note: ${edge.data.note}` : undefined,
      ].filter(Boolean)
      return `- ${out ? "→" : "←"} ${other} (${name})${details.length > 0 ? `: ${details.join("; ")}` : ""}`
    })
  return lines.length > 0 ? lines.join("\n") : "- none"
}

// ---------------------------------------------------------------------------
// Contracts

export function contractsInstructions(locale: Locale): string {
  return `You are Ghost AI, a senior software architect. A team designed a system on an architecture canvas; before writing the low-level design of each component, settle the names they share, so every design uses the same ones.

Return:
- entities: each with the component ID of the data store that owns it (only data components, marked [data]);
- events: each with the component ID of the queue, stream or topic that carries it (only [messaging] components);
- endpoints: method and path of each service's API (only [service] components); a gRPC call is method "RPC".
Derive them from the canvas connections (their labels often name the request: "GET /{code}", "INSERT links", "ClickRecorded") and the inputs. Names are in English. Keep the names listed as already designed exactly as they are, and do not list them again.

${designRules(locale)}`
}

export function contractsPrompt(
  sources: LldSources,
  canvas: LldCanvas,
  toDesign: readonly string[],
  existing: DesignContracts,
  problems: readonly string[] = [],
): string {
  const retry =
    problems.length > 0
      ? `\n\nYour previous answer was refused for these reasons; return corrected contracts:\n${problems.map((problem) => `- ${problem}`).join("\n")}`
      : ""
  return `${describeSources(sources)}

Components (ID: name (kind, technology) [design type]):
${describeComponents(canvas)}

Components being designed in this run: ${toDesign.join(", ")}

Names already designed (keep them):
${describeContracts(existing)}

Return the shared contracts.${retry}`
}

// ---------------------------------------------------------------------------
// One component

export function componentInstructions(locale: Locale): string {
  return `You are Ghost AI, a senior software architect. You write the low-level design of one component of a system designed on an architecture canvas, as a structured document. It is a proposal the team will read and challenge: precise, consistent with the canvas and with the other components' designs, and honest about what is assumed or still open.

${designRules(locale)}`
}

export interface ComponentPromptInput {
  sources: LldSources
  canvas: LldCanvas
  edges: readonly CanvasEdge[]
  component: LldComponent
  description: string
  contracts: DesignContracts | null
  /** Designs of the components connected to this one (existing or just written). */
  neighbours: readonly ComponentDesignDoc[]
  /** This component's current design, when it is redesigned. */
  previous: ComponentDesignDoc | null
  instruction?: string
  problems?: readonly string[]
}

export function componentPrompt(input: ComponentPromptInput): string {
  const { component, canvas } = input
  const type = component.designType ?? "service"
  const dialect = dialectOf(component.tech || undefined)
  const tech = component.tech ? technologyName(component.tech) : "(not given)"
  const retry =
    input.problems && input.problems.length > 0
      ? `\n\nYour previous answer was refused for these reasons; return a corrected design:\n${input.problems.map((problem) => `- ${problem}`).join("\n")}`
      : ""
  const previous = input.previous
    ? `\n\nIts current design (keep its names unless the instruction or the canvas asks for a change):\n${JSON.stringify({ summary: input.previous.summary, content: input.previous.content })}`
    : ""
  const instruction = input.instruction ? `\n\nThe team's instruction for this design: ${input.instruction}` : ""
  return `${describeSources(input.sources)}

Components (ID: name (kind, technology) [design type]):
${describeComponents(canvas)}

Shared contracts:
${describeContracts(input.contracts)}

Designs of the connected components:
${describeDesigns(input.neighbours)}

Design this component now:
- ID: ${component.id}
- Name: ${component.name}
- Kind: ${component.kind ?? "plain shape"}
- Technology: ${tech}${dialect ? ` (${DIALECT_NOTES[dialect]})` : ""}
- Detail: ${input.description || "(none)"}
- Its connections:
${describeConnectionsOf(canvas, input.edges, component.id)}

${TYPE_BRIEFS[type]}${previous}${instruction}${retry}`
}

/** The designs a component's call sees: its neighbours', existing or new. */
export function neighbourDesigns(
  canvas: LldCanvas,
  id: string,
  designs: ReadonlyMap<string, ComponentDesignDoc>,
): ComponentDesignDoc[] {
  return neighboursOf(canvas, id).flatMap((other) => {
    const design = designs.get(other)
    return design ? [design] : []
  })
}

// ---------------------------------------------------------------------------
// Flows

export function flowsInstructions(locale: Locale): string {
  return `You are Ghost AI, a senior software architect. From a system's canvas and the low-level designs of its components, write its flows: named requests ("Bob opens his short link", "A shop owner exports the month's orders") made of numbered steps. Each step goes from one component to another (by canvas ID) along a connection of the canvas, with the message it carries (an endpoint such as "GET /{code}", a query such as "GetItem links", an event such as "ClickRecorded") exactly as the designs name it, the response when one comes back, and a short note when useful.

Rules:
- At most ${LLD_LIMITS.flows} flows for the whole project and ${LLD_LIMITS.stepsPerFlow} steps per flow. Cover the main user requests first; use every canvas connection in at least one flow when possible.
- A step travels only between two components that have a connection on the canvas. Never invent a component.
- Flow names and notes are in ${LANGUAGE[locale]}; messages are identifiers, as the designs write them.
- To update an existing flow, return it with its key; give new flows an empty key.`
}

function describeFlows(set: DesignFlowSet | null): string {
  if (!set || set.flows.length === 0) return "(none yet)"
  return set.flows
    .map((flow) => JSON.stringify({ key: flow.key, name: flow.name, steps: flow.steps.map((step) => ({ from: step.from, to: step.to, message: step.message, response: step.response, note: step.note })) }))
    .join("\n")
}

export function flowsPrompt(input: {
  sources: LldSources
  canvas: LldCanvas
  designs: readonly ComponentDesignDoc[]
  existing: DesignFlowSet | null
  /** Set when the run designed one component: only its flows change. */
  onlyFor: LldComponent | null
  problems?: readonly string[]
}): string {
  const scope = input.onlyFor
    ? `This run designed one component, ${input.onlyFor.id} (${input.onlyFor.name}). Return only the flows it takes part in: the existing ones, updated to its new design (with their keys), and at most ${LLD_LIMITS.newFlowsForOne} new ones that involve it.`
    : "Return the complete list of the project's flows: the existing ones updated to the designs (with their keys) or dropped when they no longer apply, and new ones."
  const retry =
    input.problems && input.problems.length > 0
      ? `\n\nYour previous answer was refused for these reasons; return corrected flows:\n${input.problems.map((problem) => `- ${problem}`).join("\n")}`
      : ""
  const connections = input.canvas.connections
    .map((connection) => `- ${connection.source} → ${connection.target}${connection.label ? ` ("${connection.label}")` : ""}`)
    .join("\n")
  return `${describeSources(input.sources)}

Components (ID: name (kind, technology) [design type]):
${describeComponents(input.canvas)}

Connections (source → target):
${connections || "- none"}

Designs:
${describeDesigns(input.designs, 80_000)}

Existing flows:
${describeFlows(input.existing)}

${scope}${retry}`
}
