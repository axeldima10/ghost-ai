import { z } from "zod"

import type { ComponentKind } from "@/types/canvas"

// Low-level designs (spec 53): one structured document per component, of one
// of six design types, plus the project's flows. Shared by the
// `generate-lld` task, the routes and the client; no `server-only`.
//
// The schemas given to the model carry no bounds: some providers refuse
// schema constraints (spec 46). Limits are checked with code
// (`designLimitProblems`, `flowLimitProblems`), and stored documents are
// read back through `parseStoredDesign` / `parseStoredFlowSet`, which check
// both.

/** What kind of low-level design a component gets. */
export const DESIGN_TYPES = ["service", "data", "messaging", "edge", "client", "integration"] as const

export type DesignType = (typeof DESIGN_TYPES)[number]

export function isDesignType(value: unknown): value is DesignType {
  return typeof value === "string" && (DESIGN_TYPES as readonly string[]).includes(value)
}

/** The design type of each component kind; people get none. */
const DESIGN_TYPE_OF_KIND: Record<ComponentKind, DesignType | null> = {
  "web-app": "client",
  "mobile-app": "client",
  "desktop-app": "client",
  user: null,
  admin: null,
  dns: "edge",
  cdn: "edge",
  "load-balancer": "edge",
  "api-gateway": "service",
  "reverse-proxy": "edge",
  firewall: "edge",
  vpn: "edge",
  service: "service",
  function: "service",
  worker: "service",
  "cron-job": "service",
  container: "service",
  "sql-database": "data",
  "nosql-database": "data",
  cache: "data",
  "search-index": "data",
  "object-storage": "data",
  "data-warehouse": "data",
  "file-system": "data",
  "message-queue": "messaging",
  "event-stream": "messaging",
  "pubsub-topic": "messaging",
  webhook: "service",
  "auth-provider": "integration",
  "secrets-manager": "integration",
  monitoring: "integration",
  logging: "integration",
  "feature-flags": "integration",
  "third-party-api": "integration",
  "payment-provider": "integration",
  "messaging-provider": "integration",
}

/** A kind's design type, or null for people and kind-less shapes. */
export function designTypeOf(kind: ComponentKind | undefined): DesignType | null {
  return kind ? (DESIGN_TYPE_OF_KIND[kind] ?? null) : null
}

/**
 * The order designs are written in a run: what is referenced comes first
 * (stores and topics before the services that use them, services before the
 * edge and the clients that call them).
 */
export const DESIGN_ORDER: readonly DesignType[] = [
  "data",
  "messaging",
  "integration",
  "service",
  "edge",
  "client",
]

// ---------------------------------------------------------------------------
// Limits

export const LLD_LIMITS = {
  endpoints: 25,
  entities: 15,
  fieldsPerEntity: 40,
  messages: 20,
  routes: 30,
  flows: 12,
  stepsPerFlow: 20,
  /** Most items in any other list of a design. */
  listItems: 40,
  /** Longest text, in characters. */
  text: 300,
  /** Longest whole design, as JSON. */
  designJson: 40_000,
  /** Most components one run designs. */
  componentsPerRun: 30,
  /** Longest instruction ("use cursor pagination"). */
  instruction: 500,
  /** Most new flows a run for one component adds. */
  newFlowsForOne: 3,
} as const

// ---------------------------------------------------------------------------
// Field types

/** The base field types; `enum(…)`, `list<…>` and `ref<…>` build on them. */
export const FIELD_BASE_TYPES = [
  "string",
  "text",
  "integer",
  "decimal",
  "boolean",
  "timestamp",
  "date",
  "uuid",
  "json",
] as const

const ENUM_TYPE = /^enum\(\s*[A-Za-z0-9_.-]+(\s*\|\s*[A-Za-z0-9_.-]+)*\s*\)$/
const REF_TYPE = /^ref<\s*[A-Za-z][A-Za-z0-9_]*\s*>$/
const LIST_TYPE = /^list<\s*(.+)\s*>$/

/** Whether `type` is in the field type vocabulary (spec 53). */
export function isFieldType(type: string): boolean {
  const value = type.trim()
  if ((FIELD_BASE_TYPES as readonly string[]).includes(value)) return true
  if (ENUM_TYPE.test(value) || REF_TYPE.test(value)) return true
  const list = LIST_TYPE.exec(value)
  return list ? isFieldType(list[1]) : false
}

// ---------------------------------------------------------------------------
// Shapes (model-facing: descriptions, no bounds)

const fieldSchema = z.object({
  name: z.string().describe("field name in English, camelCase or snake_case as the stack uses"),
  type: z
    .string()
    .describe(
      "one of: string, text, integer, decimal, boolean, timestamp, date, uuid, json, enum(a|b|c), list<type>, ref<Entity>",
    ),
  required: z.boolean(),
  notes: z.string().describe("constraints or meaning; empty when none"),
})

export type DesignField = z.output<typeof fieldSchema>

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "RPC", "WS"] as const

export type DesignMethod = (typeof HTTP_METHODS)[number]

const endpointSchema = z.object({
  method: z.enum(HTTP_METHODS).describe("HTTP method, RPC for a gRPC or other RPC call, WS for a WebSocket"),
  path: z.string().describe("path such as /api/links/{code}, or the RPC name"),
  summary: z.string(),
  auth: z.string().describe("who may call it and how (public, API key, user session, service token)"),
  request: z.array(fieldSchema).describe("request fields (path, query and body)"),
  response: z.array(fieldSchema).describe("response fields of the success answer"),
  statusCodes: z.array(z.object({ code: z.number().int(), meaning: z.string() })),
  errors: z.array(z.string()).describe("error cases and how they are answered"),
  idempotency: z.string().describe("how retries are made safe; empty when the call is naturally idempotent"),
})

export type DesignEndpoint = z.output<typeof endpointSchema>

const serviceContentSchema = z.object({
  responsibilities: z.array(z.string()),
  endpoints: z.array(endpointSchema),
  eventsConsumed: z.array(
    z.object({
      event: z.string().describe("event name, as the topic's design names it"),
      topic: z.string().describe("component ID of the queue, stream or topic"),
      handling: z.string(),
    }),
  ),
  eventsPublished: z.array(
    z.object({
      event: z.string(),
      topic: z.string().describe("component ID of the queue, stream or topic"),
      when: z.string(),
    }),
  ),
  calls: z.array(
    z.object({
      target: z.string().describe("component ID of the service or integration called"),
      endpoint: z.string().describe('"METHOD /path" of the target\'s endpoint, or the operation name for an integration'),
      purpose: z.string(),
    }),
  ),
  dataAccess: z.array(
    z.object({
      store: z.string().describe("component ID of the data store"),
      entity: z.string().describe("entity, cache key pattern or storage path as the store's design names it"),
      mode: z.enum(["read", "write", "read-write"]),
      pattern: z.string().describe("the access pattern (query by key, range scan…)"),
    }),
  ),
  trigger: z.string().describe("schedule or trigger for workers and cron jobs; empty otherwise"),
  scaling: z.string(),
  failure: z.string().describe("failure behaviour: what happens when it or what it depends on fails"),
})

const dataContentSchema = z.object({
  entities: z.array(
    z.object({
      name: z.string().describe("entity name in English (a table, collection, item type or document type)"),
      fields: z.array(fieldSchema),
      primaryKey: z.array(z.string()).describe("field names of the primary key (partition and sort key for key-value stores)"),
      indexes: z.array(
        z.object({ name: z.string(), fields: z.array(z.string()), unique: z.boolean() }),
      ),
      relations: z.array(
        z.object({ field: z.string(), references: z.string().describe("Entity.field") }),
      ),
      notes: z.string(),
    }),
  ),
  accessPatterns: z.array(
    z.object({
      who: z.string().describe("component ID of the component that runs it"),
      query: z.string(),
      frequency: z.string().describe("how often, given or marked as assumed"),
    }),
  ),
  cacheKeys: z.array(
    z.object({
      pattern: z.string().describe("key pattern such as url:{code}"),
      value: z.string(),
      ttl: z.string(),
      invalidation: z.string(),
    }),
  ),
  storagePaths: z.array(z.object({ pattern: z.string(), contents: z.string() })),
  retention: z.string(),
})

const messagingContentSchema = z.object({
  messages: z.array(
    z.object({
      name: z.string().describe("message or event name in English, such as ClickRecorded"),
      fields: z.array(fieldSchema),
      producers: z.array(z.string()).describe("component IDs that publish it"),
      consumers: z.array(z.string()).describe("component IDs that consume it"),
      orderingKey: z.string().describe("partition or ordering key; empty when unordered"),
    }),
  ),
  delivery: z.string().describe("delivery guarantee (at least once, exactly once…)"),
  retries: z.string(),
  deadLetter: z.string(),
})

const edgeContentSchema = z.object({
  routes: z.array(
    z.object({
      match: z.string().describe("what is matched: host, path prefix, method"),
      target: z.string().describe("component ID it goes to"),
      notes: z.string(),
    }),
  ),
  healthChecks: z.array(z.string()),
  tls: z.string(),
  caching: z.array(z.string()),
  limits: z.array(z.string()),
})

const clientContentSchema = z.object({
  screens: z.array(
    z.object({
      name: z.string(),
      purpose: z.string(),
      calls: z.array(
        z.object({
          target: z.string().describe("component ID called"),
          endpoint: z.string().describe('"METHOD /path" of the target\'s endpoint'),
        }),
      ),
    }),
  ),
  localState: z.array(z.string()).describe("local state worth knowing: offline data, caches, stored tokens"),
})

const integrationContentSchema = z.object({
  operations: z.array(
    z.object({
      name: z.string().describe("operation of the external service used, such as CreatePaymentIntent"),
      purpose: z.string(),
      usedBy: z.array(z.string()).describe("component IDs that use it"),
    }),
  ),
  authentication: z.string(),
  limits: z.array(z.string()).describe("rate limits and quotas, given or marked as assumed"),
  failureHandling: z.string(),
  callbacks: z.array(
    z.object({
      name: z.string(),
      target: z.string().describe("component ID that receives it"),
      endpoint: z.string().describe('"METHOD /path" it calls on the target'),
      purpose: z.string(),
    }),
  ),
  secrets: z.array(z.string()).describe("names of the secrets it needs; never a value"),
})

export const DESIGN_CONTENT_SCHEMAS = {
  service: serviceContentSchema,
  data: dataContentSchema,
  messaging: messagingContentSchema,
  edge: edgeContentSchema,
  client: clientContentSchema,
  integration: integrationContentSchema,
} as const

export type ServiceContent = z.output<typeof serviceContentSchema>
export type DataContent = z.output<typeof dataContentSchema>
export type MessagingContent = z.output<typeof messagingContentSchema>
export type EdgeContent = z.output<typeof edgeContentSchema>
export type ClientContent = z.output<typeof clientContentSchema>
export type IntegrationContent = z.output<typeof integrationContentSchema>

export interface DesignContentByType {
  service: ServiceContent
  data: DataContent
  messaging: MessagingContent
  edge: EdgeContent
  client: ClientContent
  integration: IntegrationContent
}

const commonDraftShape = {
  summary: z.string().describe("one paragraph: what the component does in this design"),
  assumptions: z
    .array(z.string())
    .describe('numbers the user did not give, each without the "Assumed:" prefix'),
  openQuestions: z.array(z.string()).describe("business decisions left open, never guessed"),
}

/** What one component call returns, per design type (AI SDK structured output). */
export function designDraftSchema<T extends DesignType>(type: T) {
  return z.object({ ...commonDraftShape, content: DESIGN_CONTENT_SCHEMAS[type] })
}

export type DesignDraft<T extends DesignType = DesignType> = {
  summary: string
  assumptions: string[]
  openQuestions: string[]
  content: DesignContentByType[T]
}

// ---------------------------------------------------------------------------
// Inconsistencies (written by code, worded per language by the reader)

export const INCONSISTENCY_CODES = [
  /** A call names an endpoint the target does not have. */
  "unknownEndpoint",
  /** A data access names an entity, key or path the store does not have. */
  "unknownEntity",
  /** An event the topic does not carry. */
  "unknownEvent",
  /** A reference to a component that is not on the canvas. */
  "unknownComponent",
  /** A reference to a component with no connection to this one on the canvas. */
  "noConnection",
  /** A flow step between two components with no connection on the canvas. */
  "stepNoConnection",
  /** A field type outside the vocabulary. */
  "unknownFieldType",
] as const

export type InconsistencyCode = (typeof INCONSISTENCY_CODES)[number]

const inconsistencySchema = z.object({
  code: z.enum(INCONSISTENCY_CODES),
  /** Names and identifiers that fill the message (component names, not IDs). */
  values: z.record(z.string(), z.string().max(LLD_LIMITS.text)),
})

export type DesignInconsistency = z.output<typeof inconsistencySchema>

// ---------------------------------------------------------------------------
// Freshness basis (what a design was made from; see `lib/lld/basis.ts`)

const basisConnectionSchema = z.object({
  /** `out` when this component is the connection's source. */
  direction: z.enum(["out", "in"]),
  other: z.string(),
  otherLabel: z.string(),
  otherKind: z.string(),
  label: z.string(),
  protocol: z.string(),
  flow: z.string(),
})

export const designBasisSchema = z.object({
  label: z.string(),
  kind: z.string(),
  tech: z.string(),
  description: z.string(),
  connections: z.array(basisConnectionSchema),
})

export type DesignBasis = z.output<typeof designBasisSchema>
export type DesignBasisConnection = z.output<typeof basisConnectionSchema>

// ---------------------------------------------------------------------------
// Stored documents

export const LLD_DOCUMENT_VERSION = 1

/** A stored design: the draft plus who it is for and what code found. */
export type ComponentDesignDoc = {
  [T in DesignType]: {
    version: typeof LLD_DOCUMENT_VERSION
    nodeId: string
    designType: T
    /** The component's name when it was designed (its label, else its kind). */
    name: string
    kind: string
    tech: string
    summary: string
    assumptions: string[]
    openQuestions: string[]
    content: DesignContentByType[T]
    inconsistencies: DesignInconsistency[]
  }
}[DesignType]

const storedCommon = {
  version: z.literal(LLD_DOCUMENT_VERSION),
  nodeId: z.string().min(1).max(200),
  name: z.string().max(LLD_LIMITS.text),
  kind: z.string().max(60),
  tech: z.string().max(60),
  ...commonDraftShape,
  inconsistencies: z.array(inconsistencySchema),
}

const storedDesignSchema = z.discriminatedUnion("designType", [
  z.object({ ...storedCommon, designType: z.literal("service"), content: serviceContentSchema }),
  z.object({ ...storedCommon, designType: z.literal("data"), content: dataContentSchema }),
  z.object({ ...storedCommon, designType: z.literal("messaging"), content: messagingContentSchema }),
  z.object({ ...storedCommon, designType: z.literal("edge"), content: edgeContentSchema }),
  z.object({ ...storedCommon, designType: z.literal("client"), content: clientContentSchema }),
  z.object({ ...storedCommon, designType: z.literal("integration"), content: integrationContentSchema }),
])

/** One step of a flow as the model writes it. */
const flowStepDraftSchema = z.object({
  from: z.string().describe("component ID the message leaves"),
  to: z.string().describe("component ID it reaches"),
  message: z.string().describe("the request or event, such as GET /{code} or ClickRecorded"),
  response: z.string().describe("the answer that comes back; empty when none"),
  note: z.string().describe("short note; empty when none"),
})

export const flowDraftSchema = z.object({
  key: z.string().describe("the key of an existing flow this updates; empty for a new flow"),
  name: z.string().describe('a named request, such as "Bob opens his short link"'),
  steps: z.array(flowStepDraftSchema),
})

/** What the flows call returns. */
export const flowsDraftSchema = z.object({ flows: z.array(flowDraftSchema) })

export type FlowDraft = z.output<typeof flowDraftSchema>
export type FlowsDraft = z.output<typeof flowsDraftSchema>

const storedFlowStepSchema = z.object({
  from: z.string().min(1).max(200),
  to: z.string().min(1).max(200),
  message: z.string().max(LLD_LIMITS.text),
  response: z.string().max(LLD_LIMITS.text).optional(),
  note: z.string().max(LLD_LIMITS.text).optional(),
  /** The canvas connection the step travels on; null when there is none. */
  edgeId: z.string().max(200).nullable(),
})

const storedFlowSchema = z.object({
  key: z.string().min(1).max(60),
  name: z.string().min(1).max(LLD_LIMITS.text),
  steps: z.array(storedFlowStepSchema).max(LLD_LIMITS.stepsPerFlow),
})

export type DesignFlowStep = z.output<typeof storedFlowStepSchema>
export type DesignFlow = z.output<typeof storedFlowSchema>

const storedFlowSetSchema = z.object({
  version: z.literal(LLD_DOCUMENT_VERSION),
  flows: z.array(storedFlowSchema).max(LLD_LIMITS.flows),
})

export type DesignFlowSet = z.output<typeof storedFlowSetSchema>

// ---------------------------------------------------------------------------
// Limits, checked with code

function walkTexts(value: unknown, visit: (text: string, path: string) => void, path = ""): void {
  if (typeof value === "string") visit(value, path)
  else if (Array.isArray(value)) value.forEach((item, index) => walkTexts(item, visit, `${path}[${index}]`))
  else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) walkTexts(item, visit, path ? `${path}.${key}` : key)
  }
}

function walkLists(value: unknown, visit: (list: unknown[], path: string) => void, path = ""): void {
  if (Array.isArray(value)) {
    visit(value, path)
    value.forEach((item, index) => walkLists(item, visit, `${path}[${index}]`))
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) walkLists(item, visit, path ? `${path}.${key}` : key)
  }
}

/** The named limits of a design type's lists. */
function namedListLimits(type: DesignType, content: unknown): Array<{ path: string; length: number; max: number }> {
  const record = content as Record<string, unknown[] | undefined>
  const out: Array<{ path: string; length: number; max: number }> = []
  const add = (path: string, list: unknown[] | undefined, max: number) => {
    if (Array.isArray(list)) out.push({ path, length: list.length, max })
  }
  if (type === "service") add("content.endpoints", record.endpoints, LLD_LIMITS.endpoints)
  if (type === "data") {
    add("content.entities", record.entities, LLD_LIMITS.entities)
    const entities = (record.entities ?? []) as Array<{ fields?: unknown[] }>
    entities.forEach((entity, index) =>
      add(`content.entities[${index}].fields`, entity.fields, LLD_LIMITS.fieldsPerEntity),
    )
  }
  if (type === "messaging") add("content.messages", record.messages, LLD_LIMITS.messages)
  if (type === "edge") add("content.routes", record.routes, LLD_LIMITS.routes)
  return out
}

/**
 * Problems with a design's size (English, for the model's second attempt):
 * texts over 300 characters, lists over their limits, the whole design over
 * 40 000 characters as JSON. Empty when it fits.
 */
export function designLimitProblems(type: DesignType, draft: DesignDraft): string[] {
  const problems: string[] = []
  walkTexts(draft, (text, path) => {
    if (text.length > LLD_LIMITS.text) {
      problems.push(`${path} is ${text.length} characters long; keep every text within ${LLD_LIMITS.text}.`)
    }
  })
  const named = namedListLimits(type, draft.content)
  const namedPaths = new Set(named.map((item) => item.path))
  for (const { path, length, max } of named) {
    if (length > max) problems.push(`${path} has ${length} items; at most ${max}.`)
  }
  walkLists(draft, (list, path) => {
    if (!namedPaths.has(path) && list.length > LLD_LIMITS.listItems) {
      problems.push(`${path} has ${list.length} items; at most ${LLD_LIMITS.listItems}.`)
    }
  })
  const size = JSON.stringify(draft).length
  if (size > LLD_LIMITS.designJson) {
    problems.push(`The design is ${size} characters as JSON; it must fit in ${LLD_LIMITS.designJson}. Be more concise.`)
  }
  return problems.slice(0, 12)
}

/** Field types outside the vocabulary, as `{ path, type }`. */
export function unknownFieldTypes(draft: DesignDraft): Array<{ where: string; type: string }> {
  const found: Array<{ where: string; type: string }> = []
  const visit = (value: unknown, where: string): void => {
    if (Array.isArray(value)) value.forEach((item) => visit(item, where))
    else if (typeof value === "object" && value !== null) {
      const record = value as Record<string, unknown>
      if (typeof record.name === "string" && typeof record.type === "string" && typeof record.required === "boolean") {
        if (!isFieldType(record.type)) found.push({ where: `${where}.${record.name}`, type: record.type })
        return
      }
      const name = typeof record.name === "string" ? record.name : typeof record.path === "string" ? record.path : null
      for (const [key, item] of Object.entries(record)) visit(item, name && key !== "name" ? name : where)
    }
  }
  visit(draft.content, "")
  return found.map((item) => ({ ...item, where: item.where.replace(/^\./, "") }))
}

// ---------------------------------------------------------------------------
// Reading stored documents (validated again on the way out)

/** A stored design, or null when it no longer parses or breaks a limit. */
export function parseStoredDesign(value: unknown): ComponentDesignDoc | null {
  const result = storedDesignSchema.safeParse(value)
  if (!result.success) return null
  const doc = result.data as ComponentDesignDoc
  const problems = designLimitProblems(doc.designType, {
    summary: doc.summary,
    assumptions: doc.assumptions,
    openQuestions: doc.openQuestions,
    content: doc.content,
  })
  return problems.length === 0 ? doc : null
}

/** A stored flow set, or null when it no longer parses. */
export function parseStoredFlowSet(value: unknown): DesignFlowSet | null {
  const result = storedFlowSetSchema.safeParse(value)
  return result.success ? result.data : null
}

/** A stored freshness basis, or null. */
export function parseDesignBasis(value: unknown): DesignBasis | null {
  const result = designBasisSchema.safeParse(value)
  return result.success ? result.data : null
}
