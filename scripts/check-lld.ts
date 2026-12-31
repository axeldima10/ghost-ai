/**
 * Offline checks for spec 53 (low-level design per component):
 * `npm run lld:check`.
 *
 * - schemas and limits, the field type vocabulary, stored documents read back
 * - `designTypeOf` for every kind
 * - the freshness basis, its hash and the reasons a design is out of date
 * - contracts checks, reference resolution and inconsistencies
 * - generation order, which components a run designs, model call counts
 * - flow steps matched to canvas connections, the one-component limit, the
 *   flow-set merge
 * - Markdown export (one component, everything) in English and French
 * - designed flows in play mode (steps on their connections, responses back,
 *   unconnected steps skipped) and the build pack designs (canvas order, out
 *   of date, removed components left out, undesigned names)
 * - the whole core on a mock model with the "URL shortener" starter
 *   template: all components (contracts retried once), then one component
 *   with an instruction, in English and French; the AWS / DynamoDB and
 *   agnostic / PostgreSQL stacks; a component that fails twice; a provider
 *   error keeping the designs already saved
 *
 * Calls no provider and needs no environment variables.
 */
import { MockLanguageModelV4 } from "ai/test"

import { isComponentNode } from "@/lib/canvas-nodes"
import type { Locale } from "@/lib/i18n/config"
import { designBasisHash, designBasisOf, designChanges, designFreshness } from "@/lib/lld/basis"
import { designableComponents, lldCanvasOf } from "@/lib/lld/canvas"
import { flowInvolves, limitFlowsForOne, matchFlows, mergeFlowSets, relinkFlow } from "@/lib/lld/flows"
import { generateLldPayloadSchema, lldRequestSchema } from "@/lib/lld/input"
import { packDesignsOf, undesignedComponentNames } from "@/lib/lld/pack"
import { designedPlayFlows } from "@/lib/lld/play"
import { allDesignsMarkdown, designMarkdown, flowsMarkdown, inconsistencyText } from "@/lib/lld/markdown"
import {
  checkContracts,
  contractsOfDesigns,
  endpointKey,
  knownInterfaces,
  parseEndpointRef,
  resolveReferences,
} from "@/lib/lld/references"
import {
  COMPONENT_KINDS,
  type CanvasEdge,
  type CanvasNode,
  type CanvasSnapshot,
  type ComponentNode,
} from "@/types/canvas"
import {
  DESIGN_TYPES,
  LLD_LIMITS,
  designLimitProblems,
  designTypeOf,
  isFieldType,
  parseStoredDesign,
  parseStoredFlowSet,
  type ComponentDesignDoc,
  type DesignDraft,
  type DesignFlow,
  type DesignFlowSet,
} from "@/lib/lld/schema"
import { lldModelCalls, selectComponentsToDesign } from "@/lib/lld/selection"
import { applyStack, localizeTemplate, templateOf, type TemplateStack } from "@/lib/starter-templates"
import enMessages from "@/messages/en.json"
import frMessages from "@/messages/fr.json"
import { describeCanvasForSpec, describeChatForSpec } from "@/trigger/spec/instructions"
import { generationOrder, LldNothingDesignedError, writeDesigns, type DesignToSave } from "@/trigger/lld/write-designs"

let failures = 0
let passes = 0

function check(name: string, condition: boolean): void {
  if (condition) {
    passes += 1
  } else {
    failures += 1
    console.error(`✗ ${name}`)
  }
}

// ---------------------------------------------------------------------------
// Fixtures

type MessageTree = { [key: string]: string | MessageTree }

const AGNOSTIC_SQL: TemplateStack = { cloud: "agnostic", language: "go", web: "react", mobile: "ios", data: "relational" }

function urlShortener(locale: Locale, stack?: TemplateStack): CanvasSnapshot {
  const template = templateOf("url-shortener")
  if (!template) throw new Error("The URL shortener template is missing")
  const messages = (locale === "fr" ? frMessages : enMessages) as unknown as MessageTree
  const items = ((messages.editor as MessageTree).templates as MessageTree).items as MessageTree
  const canvas = (items[template.messageKey] as MessageTree).canvas as MessageTree
  const localized = localizeTemplate(stack ? applyStack(template, stack) : template, (key, values) => {
    const text = canvas[key]
    if (typeof text !== "string") throw new Error(`Missing canvas message ${key}`)
    return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name])
  })
  return { nodes: localized.nodes, edges: localized.edges }
}

const field = (name: string, type: string, required = true) => ({ name, type, required, notes: "" })

/** A plausible design of each URL shortener component, using the shared names. */
function shortenerDesign(id: string, options: { badCall?: boolean; instruction?: boolean } = {}): DesignDraft {
  const common = {
    summary: `Design of ${id}.`,
    assumptions: ["100 redirects per new link."],
    openQuestions: ["How long are links kept?"],
  }
  switch (id) {
    case "urlStore":
      return {
        ...common,
        content: {
          entities: [
            {
              name: "links",
              fields: [field("code", "string"), field("url", "text"), field("createdAt", "timestamp"), field("owner", "ref<User>", false)],
              primaryKey: ["code"],
              indexes: [],
              relations: [],
              notes: "",
            },
          ],
          accessPatterns: [
            { who: "shortenApi", query: "PutItem links by code", frequency: "Assumed: 10 per second" },
            { who: "redirectApi", query: "GetItem links by code", frequency: "on a cache miss" },
          ],
          cacheKeys: [],
          storagePaths: [],
          retention: "",
        },
      }
    case "urlCache":
      return {
        ...common,
        content: {
          entities: [],
          accessPatterns: [{ who: "redirectApi", query: "GET url:{code}", frequency: "every redirect" }],
          cacheKeys: [{ pattern: "url:{code}", value: "the long URL", ttl: "24 h", invalidation: "on delete" }],
          storagePaths: [],
          retention: "",
        },
      }
    case "analytics":
      return {
        ...common,
        content: {
          entities: [
            { name: "clicks", fields: [field("code", "string"), field("at", "timestamp"), field("country", "enum(fr|us|other)")], primaryKey: ["code", "at"], indexes: [], relations: [{ field: "code", references: "links.code" }], notes: "" },
          ],
          accessPatterns: [{ who: "clickEvents", query: "INSERT clicks in batches", frequency: "every minute" }],
          cacheKeys: [],
          storagePaths: [],
          retention: "13 months",
        },
      }
    case "clickEvents":
      return {
        ...common,
        content: {
          messages: [
            { name: "ClickRecorded", fields: [field("code", "string"), field("at", "timestamp")], producers: ["redirectApi"], consumers: ["analytics"], orderingKey: "code" },
          ],
          delivery: "at least once",
          retries: "3 times",
          deadLetter: "kept 14 days",
        },
      }
    case "idGenerator":
      return {
        ...common,
        content: {
          responsibilities: ["Hands out ID ranges."],
          endpoints: [
            { method: "RPC", path: "ReserveRange", summary: "Reserves 1,000 IDs.", auth: "service token", request: [], response: [field("start", "integer"), field("end", "integer")], statusCodes: [], errors: [], idempotency: "" },
          ],
          eventsConsumed: [],
          eventsPublished: [],
          calls: [],
          dataAccess: [],
          trigger: "",
          scaling: "one leader",
          failure: "callers keep their range",
        },
      }
    case "shortenApi":
      return {
        ...common,
        content: {
          responsibilities: ["Creates short links."],
          endpoints: [
            { method: "POST", path: "/api/links", summary: "Creates a link.", auth: "public", request: [field("url", "text")], response: [field("code", "string"), field("shortUrl", "text")], statusCodes: [{ code: 201, meaning: "created" }], errors: ["invalid URL → 400"], idempotency: "Idempotency-Key header" },
          ],
          eventsConsumed: [],
          eventsPublished: [],
          calls: [
            { target: "idGenerator", endpoint: options.badCall ? "POST /links/batch" : "RPC ReserveRange", purpose: "reserve IDs" },
          ],
          dataAccess: [{ store: "urlStore", entity: "links", mode: "write", pattern: "put by code" }],
          trigger: "",
          scaling: "stateless",
          failure: "returns 503",
        },
      }
    case "redirectApi":
      return {
        ...common,
        content: {
          responsibilities: ["Resolves codes."],
          endpoints: [
            { method: "GET", path: "/{code}", summary: "Redirects.", auth: "public", request: [field("code", "string")], response: [], statusCodes: [{ code: 301, meaning: "found" }, { code: 404, meaning: "unknown code" }], errors: [], idempotency: "" },
            ...(options.instruction
              ? [{ method: "GET" as const, path: "/api/links", summary: "Lists links with a cursor.", auth: "user session", request: [field("cursor", "string", false)], response: [field("items", "list<ref<links>>"), field("nextCursor", "string", false)], statusCodes: [], errors: [], idempotency: "" }]
              : []),
          ],
          eventsConsumed: [],
          eventsPublished: [{ event: "ClickRecorded", topic: "clickEvents", when: "after each redirect" }],
          calls: [],
          dataAccess: [
            { store: "urlCache", entity: "url:{code}", mode: "read", pattern: "get by key" },
            { store: "urlStore", entity: "links", mode: "read", pattern: "get by code on a miss" },
          ],
          trigger: "",
          scaling: "stateless",
          failure: "serves from the store when the cache is down",
        },
      }
    case "loadBalancer":
      return {
        ...common,
        content: {
          routes: [
            { match: "POST /api/links", target: "shortenApi", notes: "" },
            { match: "GET /{code}", target: "redirectApi", notes: "" },
          ],
          healthChecks: ["GET /healthz every 10 s"],
          tls: "terminated here",
          caching: [],
          limits: [],
        },
      }
    case "browser":
      return {
        ...common,
        content: {
          screens: [{ name: "Home", purpose: "Paste a URL", calls: [{ target: "loadBalancer", endpoint: "POST /api/links" }] }],
          localState: [],
        },
      }
    default:
      throw new Error(`No mock design for ${id}`)
  }
}

const GOOD_CONTRACTS = {
  entities: [
    { name: "links", store: "urlStore" },
    { name: "clicks", store: "analytics" },
  ],
  events: [{ name: "ClickRecorded", topic: "clickEvents" }],
  endpoints: [
    { service: "shortenApi", method: "POST", path: "/api/links" },
    { service: "redirectApi", method: "GET", path: "/{code}" },
    { service: "idGenerator", method: "RPC", path: "ReserveRange" },
  ],
}

const BAD_CONTRACTS = {
  ...GOOD_CONTRACTS,
  entities: [...GOOD_CONTRACTS.entities, { name: "orders", store: "nowhere" }],
}

const step = (from: string, to: string, message: string, response = "", note = "") => ({ from, to, message, response, note })

const ALL_FLOWS = {
  flows: [
    {
      key: "",
      name: "Alice shortens a link",
      steps: [
        step("browser", "loadBalancer", "POST /api/links"),
        step("loadBalancer", "shortenApi", "POST /api/links"),
        step("shortenApi", "idGenerator", "RPC ReserveRange", "start, end"),
        step("shortenApi", "urlStore", "PutItem links"),
      ],
    },
    {
      key: "",
      name: "Bob opens his short link",
      steps: [
        step("browser", "loadBalancer", "GET /{code}"),
        step("loadBalancer", "redirectApi", "GET /{code}", "301"),
        step("redirectApi", "urlCache", "GET url:{code}"),
        step("redirectApi", "urlStore", "GetItem links", "", "only on a miss"),
        step("redirectApi", "clickEvents", "ClickRecorded"),
        step("clickEvents", "analytics", "INSERT clicks"),
        // No connection on the canvas: kept and marked.
        step("browser", "urlStore", "GET links"),
        // Not a component: dropped.
        step("redirectApi", "ghost", "PING"),
      ],
    },
  ],
}

const ONE_FLOWS = {
  flows: [
    { key: "bob-opens-his-short-link", name: "Bob opens his short link", steps: [step("loadBalancer", "redirectApi", "GET /{code}"), step("redirectApi", "urlCache", "GET url:{code}")] },
    ...[1, 2, 3, 4].map((n) => ({ key: "", name: `Carol lists her links ${n}`, steps: [step("loadBalancer", "redirectApi", "GET /api/links")] })),
    { key: "", name: "Not about the redirect API", steps: [step("shortenApi", "urlStore", "PutItem links")] },
  ],
}

// ---------------------------------------------------------------------------
// Mock model

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
}

interface MockScript {
  contracts: unknown[]
  design: (id: string, attempt: number) => DesignDraft | string
  flows: unknown
  /** Throws (a provider error) when this component is asked for. */
  failOn?: string
}

interface MockCalls {
  contracts: number
  components: Map<string, number>
  flows: number
  prompts: string[]
}

function mockModel(script: MockScript): { model: MockLanguageModelV4; calls: MockCalls } {
  const calls: MockCalls = { contracts: 0, components: new Map(), flows: 0, prompts: [] }
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      const prompt = JSON.stringify(options.prompt)
      calls.prompts.push(prompt)
      let text: string
      if (prompt.includes("settle the names they share")) {
        text = JSON.stringify(script.contracts[Math.min(calls.contracts, script.contracts.length - 1)])
        calls.contracts += 1
      } else if (prompt.includes("Design this component now")) {
        const id = /- ID: ([A-Za-z0-9_-]+)/.exec(prompt)?.[1] ?? "unknown"
        if (script.failOn === id) throw new Error("provider down")
        const attempt = calls.components.get(id) ?? 0
        calls.components.set(id, attempt + 1)
        const answer = script.design(id, attempt)
        text = typeof answer === "string" ? answer : JSON.stringify(answer)
      } else {
        calls.flows += 1
        text = JSON.stringify(script.flows)
      }
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: USAGE,
        warnings: [],
      }
    },
  })
  return { model, calls }
}

interface RunInput {
  locale: Locale
  canvas: CanvasSnapshot
  nodeIds: string[]
  existing?: ComponentDesignDoc[]
  existingFlows?: DesignFlowSet | null
  instruction?: string
  script: Partial<MockScript>
}

async function run(input: RunInput) {
  const { model, calls } = mockModel({
    contracts: input.script.contracts ?? [GOOD_CONTRACTS],
    design: input.script.design ?? ((id) => shortenerDesign(id)),
    flows: input.script.flows ?? ALL_FLOWS,
    failOn: input.script.failOn,
  })
  const saved: DesignToSave[] = []
  let flowSet: DesignFlowSet | null = input.existingFlows ?? null
  const progress: string[] = []
  const promise = writeDesigns({
    model,
    locale: input.locale,
    nodes: input.canvas.nodes,
    edges: input.canvas.edges,
    nodeIds: input.nodeIds,
    instruction: input.instruction,
    existing: input.existing ?? [],
    existingFlows: input.existingFlows ?? null,
    sources: {
      projectName: "Link shortener",
      canvas: describeCanvasForSpec(input.canvas.nodes, input.canvas.edges),
      chat: describeChatForSpec([]),
      latestSpec: null,
      stack: null,
    },
    saveDesign: async (design) => {
      saved.push(design)
    },
    saveFlows: async (flows, removed) => {
      flowSet = mergeFlowSets(flowSet, flows, removed)
      return flowSet.flows.length
    },
    onProgress: (p) => {
      progress.push(p.phase)
    },
  })
  return { promise, saved, calls, progress, flowSet: () => flowSet }
}

function componentIds(canvas: CanvasSnapshot): string[] {
  return designableComponents(lldCanvasOf(canvas.nodes, canvas.edges)).map((component) => component.id)
}

// ---------------------------------------------------------------------------

async function main() {
  const canvas = urlShortener("en")
  const lld = lldCanvasOf(canvas.nodes, canvas.edges)

  // --- designTypeOf -----------------------------------------------------------
  check("36 kinds", COMPONENT_KINDS.length === 36)
  check("people get no design", designTypeOf("user") === null && designTypeOf("admin") === null)
  check(
    "every other kind has a design type",
    COMPONENT_KINDS.filter((kind) => kind !== "user" && kind !== "admin").every((kind) => DESIGN_TYPES.includes(designTypeOf(kind) as never)),
  )
  check("kind-less shape gets none", designTypeOf(undefined) === null)
  check(
    "kinds map to the spec's types",
    designTypeOf("api-gateway") === "service" &&
      designTypeOf("webhook") === "service" &&
      designTypeOf("cache") === "data" &&
      designTypeOf("pubsub-topic") === "messaging" &&
      designTypeOf("vpn") === "edge" &&
      designTypeOf("desktop-app") === "client" &&
      designTypeOf("messaging-provider") === "integration",
  )

  // --- Field types and limits -------------------------------------------------
  check(
    "field type vocabulary",
    ["string", "uuid", "enum(a|b|c)", "list<integer>", "list<ref<Link>>", "ref<Link>"].every(isFieldType) &&
      !["varchar(20)", "enum()", "list<>", "Object", "ref<>"].some(isFieldType),
  )
  const service = shortenerDesign("shortenApi")
  check("a plausible design fits", designLimitProblems("service", service).length === 0)
  const tooMany = { ...service, content: { ...(service.content as object), endpoints: Array.from({ length: 26 }, () => (service as DesignDraft<"service">).content.endpoints[0]) } } as DesignDraft
  check("26 endpoints refused", designLimitProblems("service", tooMany).some((p) => p.includes("content.endpoints")))
  const longText = { ...service, summary: "x".repeat(LLD_LIMITS.text + 1) }
  check("a 301-character text refused", designLimitProblems("service", longText).some((p) => p.startsWith("summary")))
  const huge = {
    ...service,
    openQuestions: Array.from({ length: 40 }, () => "q".repeat(299)),
    assumptions: Array.from({ length: 40 }, () => "a".repeat(299)),
    content: {
      ...(service as DesignDraft<"service">).content,
      responsibilities: Array.from({ length: 40 }, () => "r".repeat(299)),
      scaling: "s",
      eventsConsumed: Array.from({ length: 40 }, () => ({ event: "e".repeat(80), topic: "clickEvents", handling: "h".repeat(200) })),
    },
  } as DesignDraft
  check("a design over 40 000 characters refused", designLimitProblems("service", huge).some((p) => p.includes("40000")))
  const store = shortenerDesign("urlStore") as DesignDraft<"data">
  const wide = { ...store, content: { ...store.content, entities: [{ ...store.content.entities[0], fields: Array.from({ length: 41 }, (_, i) => field(`f${i}`, "string")) }] } }
  check("41 fields refused", designLimitProblems("data", wide).some((p) => p.includes("fields")))
  check("input: instruction over 500 refused", !lldRequestSchema.safeParse({ roomId: "r", mode: "all", instruction: "x".repeat(501) }).success)
  check("input: unknown mode refused", !lldRequestSchema.safeParse({ roomId: "r", mode: "some" }).success)
  check(
    "payload: at most 30 components, never a key",
    !generateLldPayloadSchema.safeParse({ projectId: "p", roomId: "r", nodeIds: Array.from({ length: 31 }, (_, i) => `n${i}`), connectionId: "c", userId: "u" }).success &&
      !("apiKey" in generateLldPayloadSchema.shape),
  )

  // --- Freshness basis --------------------------------------------------------
  const basis = designBasisOf(canvas.nodes, canvas.edges, "urlCache")
  check("basis of a component", basis !== null && basis.tech === "elasticache" && basis.connections.length === 1)
  check("no basis for a zone or a missing node", designBasisOf(canvas.nodes, canvas.edges, "vpc") === null && designBasisOf(canvas.nodes, canvas.edges, "nope") === null)
  const shuffled = designBasisOf([...canvas.nodes].reverse(), [...canvas.edges].reverse(), "urlCache")
  check("same canvas, same hash (order does not matter)", basis !== null && shuffled !== null && designBasisHash(basis) === designBasisHash(shuffled))
  const moved = canvas.nodes.map((node) => (node.id === "urlCache" ? { ...node, position: { x: 999, y: 999 } } : node))
  const movedBasis = designBasisOf(moved, canvas.edges, "urlCache")
  check("moving a component keeps it up to date", basis !== null && movedBasis !== null && designBasisHash(basis) === designBasisHash(movedBasis))
  const retech = canvas.nodes.map((node) =>
    node.id === "urlCache" ? ({ ...node, data: { ...node.data, tech: "redis" } } as CanvasNode) : node,
  )
  const retechBasis = designBasisOf(retech, canvas.edges, "urlCache")
  const techChange = basis && retechBasis ? designFreshness({ basis, basisHash: designBasisHash(basis) }, retechBasis) : null
  check(
    "changing the technology makes it out of date, with the reason",
    techChange?.state === "stale" && techChange.changes.some((c) => c.code === "techChanged" && c.from === "elasticache" && c.to === "redis"),
  )
  const fewerEdges = canvas.edges.filter((edge) => edge.id !== "redirectApi->urlCache")
  const noEdge = designBasisOf(canvas.nodes, fewerEdges, "urlCache")
  const edgeChange = basis && noEdge ? designChanges(basis, noEdge) : []
  check("removing a connection: connections changed", edgeChange.some((c) => c.code === "connectionsChanged" && c.removed === 1))
  const relabel = canvas.edges.map((edge) =>
    edge.id === "redirectApi->urlCache" ? { ...edge, data: { ...edge.data, label: "MGET url:{code}" } } : edge,
  ) as CanvasEdge[]
  const relabelBasis = designBasisOf(canvas.nodes, relabel, "urlCache")
  check("relabelling a connection: changed", basis !== null && relabelBasis !== null && designChanges(basis, relabelBasis).some((c) => c.code === "connectionsChanged" && c.changed === 1))
  check(
    "deleting a component: removed",
    basis !== null && designFreshness({ basis, basisHash: designBasisHash(basis) }, null).state === "removed",
  )

  // --- Selection --------------------------------------------------------------
  const all = selectComponentsToDesign(canvas.nodes, canvas.edges, [], "missing")
  check("missing on a fresh canvas: the 9 components", all.ok && all.nodeIds.length === 9)
  const hashOf = (id: string) => designBasisHash(designBasisOf(canvas.nodes, canvas.edges, id)!)
  const latest = componentIds(canvas).map((id) => ({ nodeId: id, basisHash: id === "urlCache" ? "stale" : hashOf(id) }))
  const nothing = selectComponentsToDesign(canvas.nodes, canvas.edges, latest, "missing")
  check("missing when all designed: nothing to design", !nothing.ok && nothing.error === "nothing_to_design")
  const outdated = selectComponentsToDesign(canvas.nodes, canvas.edges, latest, "outdated")
  check("outdated: only the stale one", outdated.ok && outdated.nodeIds.join() === "urlCache")
  const selected = selectComponentsToDesign(canvas.nodes, canvas.edges, latest, "all", ["redirectApi", "vpc"])
  check("all with a selection: designable ones only", selected.ok && selected.nodeIds.join() === "redirectApi")
  const many: CanvasNode[] = Array.from({ length: 31 }, (_, i) => ({
    id: `s${i}`,
    type: "canvasNode",
    position: { x: i * 10, y: 0 },
    data: { label: `S${i}`, color: "blue", shape: "rectangle", kind: "service" },
  })) as ComponentNode[]
  const tooBig = selectComponentsToDesign(many, [], [], "all")
  check("more than 30: too many components", !tooBig.ok && tooBig.error === "too_many_components" && tooBig.count === 31)
  check("model calls: components + 2 for a first or multi run, + 1 for one", lldModelCalls(9, false) === 11 && lldModelCalls(1, true) === 2 && lldModelCalls(1, false) === 3)

  // --- Generation order -------------------------------------------------------
  const order = generationOrder(lld, componentIds(canvas)).map((component) => component.designType)
  const rank = (type: string | null) => ["data", "messaging", "integration", "service", "edge", "client"].indexOf(type ?? "")
  check("order: data, messaging, integrations, services, edge, clients", order.every((type, i) => i === 0 || rank(order[i - 1]) <= rank(type)))
  check("order: stores first, the web app last", order[0] === "data" && order[order.length - 1] === "client")

  // --- Contracts --------------------------------------------------------------
  const contractCheck = checkContracts(BAD_CONTRACTS as never, lld, [])
  check("contracts: unknown owner reported and dropped", contractCheck.problems.some((p) => p.includes("nowhere")) && !contractCheck.contracts.entities.some((e) => e.name === "orders"))
  const wrongType = checkContracts({ entities: [{ name: "links", store: "redirectApi" }], events: [], endpoints: [] }, lld, [])
  check("contracts: wrong design type reported", wrongType.problems.some((p) => p.includes("not a data component")))
  const dupes = checkContracts({ entities: [], events: [{ name: "ClickRecorded", topic: "clickEvents" }, { name: "clickrecorded", topic: "clickEvents" }], endpoints: [] }, lld, [])
  check("contracts: duplicate event reported", dupes.problems.some((p) => p.includes("more than once")) && dupes.contracts.events.length === 1)

  // --- References -------------------------------------------------------------
  check("endpoint keys ignore parameter names", endpointKey("GET", "/links/{code}/") === endpointKey("get", "/links/:id"))
  check("endpoint refs parse", parseEndpointRef("post /api/links")?.method === "POST" && parseEndpointRef("ReserveRange") === null)

  // --- Core on a mock model: all components -----------------------------------
  for (const locale of ["en", "fr"] as const) {
    const label = `${locale} all`
    const fixture = urlShortener(locale)
    const first = await run({
      locale,
      canvas: fixture,
      nodeIds: componentIds(fixture),
      script: {
        contracts: [BAD_CONTRACTS, GOOD_CONTRACTS],
        design: (id) => shortenerDesign(id, { badCall: id === "shortenApi" }),
      },
    })
    const result = await first.promise
    check(`${label}: 9 components designed`, result.designed.length === 9 && result.failed.length === 0)
    check(`${label}: contracts retried once with the problems`, first.calls.contracts === 2 && first.calls.prompts.some((p) => p.includes("previous answer was refused")))
    check(`${label}: one call per component, then one flows call`, [...first.calls.components.values()].every((n) => n === 1) && first.calls.flows === 1)
    check(`${label}: saved in reference order`, first.saved[0].doc.designType === "data" && first.saved[first.saved.length - 1].doc.designType === "client")
    check(`${label}: progress contracts → writing → flows`, first.progress[0] === "contracts" && first.progress.includes("writing") && first.progress[first.progress.length - 1] === "flows")
    const docs = first.saved.map((item) => item.doc)
    const byId = new Map(docs.map((doc) => [doc.nodeId, doc]))
    const redirect = byId.get("redirectApi")
    const storeDoc = byId.get("urlStore")
    const cacheDoc = byId.get("urlCache")
    const events = byId.get("clickEvents")
    check(
      `${label}: the redirect API reads links and url:{code} by the names the store and cache define`,
      redirect?.designType === "service" &&
        storeDoc?.designType === "data" &&
        cacheDoc?.designType === "data" &&
        redirect.content.dataAccess.some((a) => a.store === "urlStore" && storeDoc.content.entities.some((e) => e.name === a.entity)) &&
        redirect.content.dataAccess.some((a) => a.store === "urlCache" && cacheDoc.content.cacheKeys.some((k) => k.pattern === a.entity)) &&
        redirect.inconsistencies.length === 0,
    )
    check(
      `${label}: click events carries the event the redirect API publishes and analytics consumes`,
      events?.designType === "messaging" &&
        events.content.messages.some((m) => m.name === "ClickRecorded" && m.producers.includes("redirectApi") && m.consumers.includes("analytics")) &&
        events.inconsistencies.length === 0,
    )
    const shorten = byId.get("shortenApi")
    check(
      `${label}: a wrong reference is an inconsistency, not a silent fix`,
      shorten?.designType === "service" &&
        shorten.content.calls[0].endpoint === "POST /links/batch" &&
        shorten.inconsistencies.some((i) => i.code === "unknownEndpoint" && i.values.endpoint === "POST /links/batch" && i.values.target === (locale === "fr" ? "Générateur d'ID" : "ID generator")),
    )
    check(`${label}: every saved design reads back`, docs.every((doc) => parseStoredDesign(JSON.parse(JSON.stringify(doc))) !== null))
    check(`${label}: names are the canvas labels`, redirect?.name === fixture.nodes.filter(isComponentNode).find((n) => n.id === "redirectApi")?.data.label)
    const flows = first.flowSet()
    check(`${label}: two flows saved`, result.flowCount === 2 && flows?.flows.length === 2)
    const open = flows?.flows.find((flow) => flow.key === "bob-opens-his-short-link")
    check(`${label}: a step on a missing component dropped`, open?.steps.length === 7)
    check(`${label}: a step with no connection kept and marked`, open?.steps.some((s) => s.from === "browser" && s.to === "urlStore" && s.edgeId === null) === true)
    check(
      `${label}: every other step lies on a canvas connection`,
      flows?.flows.every((flow) => flow.steps.every((s) => s.edgeId === null || fixture.edges.some((e) => e.id === s.edgeId && ((e.source === s.from && e.target === s.to) || (e.source === s.to && e.target === s.from))))) === true &&
        flows.flows.flatMap((f) => f.steps).filter((s) => s.edgeId === null).length === 1,
    )
    check(`${label}: flows read back`, parseStoredFlowSet(JSON.parse(JSON.stringify(flows))) !== null)
    check(
      `${label}: the prompts ask for the language and keep the technologies`,
      first.calls.prompts.some((p) => p.includes(locale === "fr" ? "French (fran" : "written in English")) &&
        first.calls.prompts.some((p) => p.includes("Keep every technology exactly as the canvas says")),
    )
    check(`${label}: the AWS stack's store is designed as DynamoDB`, first.calls.prompts.some((p) => p.includes("- ID: urlStore") && p.includes("DynamoDB: design items")))

    // --- One component with an instruction --------------------------------------
    const second = await run({
      locale,
      canvas: fixture,
      nodeIds: ["redirectApi"],
      existing: docs,
      existingFlows: flows,
      instruction: "use cursor pagination",
      script: { flows: ONE_FLOWS, design: (id) => shortenerDesign(id, { instruction: true }) },
    })
    const one = await second.promise
    check(`${label} one: only that component designed`, one.designed.join() === "redirectApi" && second.saved.length === 1)
    check(`${label} one: no contracts call`, second.calls.contracts === 0 && !one.usedContracts)
    check(`${label} one: the instruction reaches the prompt`, second.calls.prompts.some((p) => p.includes("use cursor pagination")))
    check(`${label} one: the previous design is given`, second.calls.prompts.some((p) => p.includes("Its current design")))
    const after = second.flowSet()
    const shortens = after?.flows.find((flow) => flow.key === "alice-shortens-a-link")
    check(`${label} one: flows it is not in are unchanged`, JSON.stringify(shortens) === JSON.stringify(flows?.flows.find((f) => f.key === "alice-shortens-a-link")))
    check(`${label} one: its flow updated`, after?.flows.find((f) => f.key === "bob-opens-his-short-link")?.steps.length === 2)
    check(`${label} one: at most 3 new flows, all involving it`, after !== null && after.flows.length === 5 && after.flows.every((f) => f.key === "alice-shortens-a-link" || flowInvolves(f, "redirectApi")))
  }

  // --- Stacks -----------------------------------------------------------------
  const sql = urlShortener("en", AGNOSTIC_SQL)
  const sqlRun = await run({ locale: "en", canvas: sql, nodeIds: ["urlStore"], script: {} })
  await sqlRun.promise
  check("the agnostic / PostgreSQL store is designed as SQL tables", sqlRun.calls.prompts.some((p) => p.includes("- ID: urlStore") && p.includes("a SQL database: design tables")))

  // --- Failures ---------------------------------------------------------------
  const failing = await run({
    locale: "en",
    canvas,
    nodeIds: componentIds(canvas),
    script: { design: (id) => (id === "analytics" ? "not json" : shortenerDesign(id)) },
  })
  const partial = await failing.promise
  check("a component that fails twice is skipped, the run goes on", partial.failed.join() === "analytics" && partial.designed.length === 8 && failing.calls.components.get("analytics") === 2)
  const tooLong = await run({
    locale: "en",
    canvas,
    nodeIds: ["urlStore"],
    script: { design: (_id, attempt) => (attempt === 0 ? { ...shortenerDesign("urlStore"), summary: "x".repeat(400) } : shortenerDesign("urlStore")) },
  })
  await tooLong.promise
  check("a design over the limits is retried with the problems", tooLong.calls.components.get("urlStore") === 2 && tooLong.calls.prompts.some((p) => p.includes("keep every text within 300")))
  const order9 = generationOrder(lld, componentIds(canvas)).map((c) => c.id)
  const stopped = await run({ locale: "en", canvas, nodeIds: componentIds(canvas), script: { failOn: order9[8] } })
  let threw = false
  try {
    await stopped.promise
  } catch {
    threw = true
  }
  check("a provider error at the 9th component keeps the first 8", threw && stopped.saved.length === 8)
  const none = await run({ locale: "en", canvas, nodeIds: ["urlStore"], script: { design: () => "nope" } })
  let nothingDesigned = false
  try {
    await none.promise
  } catch (error) {
    nothingDesigned = error instanceof LldNothingDesignedError
  }
  check("nothing designed fails the run", nothingDesigned)

  // --- Flow helpers -----------------------------------------------------------
  const matched = matchFlows(ALL_FLOWS.flows, lld)
  check("flows: keys from names, steps matched", matched.flows.length === 2 && matched.droppedSteps === 1)
  const dup = matchFlows([...ALL_FLOWS.flows, ALL_FLOWS.flows[0]], lld)
  check("flows: duplicate keys dropped", dup.flows.length === 2)
  const limited = limitFlowsForOne(matchFlows(ONE_FLOWS.flows, lld, new Set(["bob-opens-his-short-link"])).flows, "redirectApi", new Set(["bob-opens-his-short-link"]))
  check("flows: one component keeps its flows and 3 new", limited.length === 4)
  const base: DesignFlowSet = { version: 1, flows: matched.flows }
  const mine: DesignFlow = { key: "new-one", name: "New one", steps: [{ from: "browser", to: "loadBalancer", message: "GET /", edgeId: "browser->loadBalancer" }] }
  const concurrent: DesignFlowSet = { version: 1, flows: [...matched.flows, { ...mine, key: "theirs", name: "Theirs" }] }
  const merged = mergeFlowSets(concurrent, [mine], new Set(["alice-shortens-a-link"]))
  check("merge: keeps a concurrent run's flow, drops what the run removed, adds its own", merged.flows.map((f) => f.key).join() === "bob-opens-his-short-link,theirs,new-one")
  const replaced = mergeFlowSets(base, [{ ...matched.flows[0], name: "Renamed" }])
  check("merge: last writer wins on the same key", replaced.flows[0].name === "Renamed" && replaced.flows.length === 2)
  const capped = mergeFlowSets(null, Array.from({ length: 14 }, (_, i) => ({ ...mine, key: `f${i}` })))
  check("merge: at most 12 flows", capped.flows.length === 12)
  const relinked = relinkFlow(matched.flows[1], lldCanvasOf(canvas.nodes, fewerEdges))
  check("relink: a deleted connection unlinks its step", relinked.steps.some((s) => s.from === "redirectApi" && s.to === "urlCache" && s.edgeId === null))

  // --- Reference resolution directly ------------------------------------------
  const interfaces = knownInterfaces([], contractsOfDesigns([]))
  const lonely = resolveReferences("service", shortenerDesign("redirectApi"), { canvas: lld, interfaces, nodeId: "idGenerator" })
  check("references: talking to an unconnected component is reported", lonely.some((i) => i.code === "noConnection"))
  const ghost = resolveReferences(
    "data",
    { ...shortenerDesign("urlStore"), content: { ...(shortenerDesign("urlStore") as DesignDraft<"data">).content, accessPatterns: [{ who: "ghost", query: "x", frequency: "" }] } } as DesignDraft,
    { canvas: lld, interfaces, nodeId: "urlStore" },
  )
  check("references: a component not on the canvas is reported", ghost.some((i) => i.code === "unknownComponent" && i.values.ref === "ghost"))
  check("references: field types outside the vocabulary reported", resolveReferences("data", shortenerDesign("urlStore"), { canvas: lld, interfaces, nodeId: "urlStore" }).every((i) => i.code !== "unknownFieldType"))
  const badType = { ...store, content: { ...store.content, entities: [{ ...store.content.entities[0], fields: [field("price", "money")] }] } }
  check("references: unknown field type found", resolveReferences("data", badType, { canvas: lld, interfaces, nodeId: "urlStore" }).some((i) => i.code === "unknownFieldType" && i.values.type === "money"))

  // --- Markdown ---------------------------------------------------------------
  const first = await run({ locale: "en", canvas, nodeIds: componentIds(canvas), script: { design: (id) => shortenerDesign(id, { badCall: id === "shortenApi" }) } })
  await first.promise
  const docs = first.saved.map((s) => s.doc)
  const shortenDoc = docs.find((d) => d.nodeId === "shortenApi")!
  const flowSet = first.flowSet()
  const enMd = designMarkdown(shortenDoc, { locale: "en", canvas: lld, flows: flowSet, state: "stale" })
  check(
    "markdown: title, API table, assumptions, inconsistencies, flows",
    enMd.startsWith("# Shorten API (service · Go)") &&
      enMd.includes("### `POST /api/links`") &&
      enMd.includes("| Field | Type | Required | Notes |") &&
      enMd.includes("Assumed: 100 redirects") &&
      enMd.includes("## Inconsistencies") &&
      enMd.includes("Calls `POST /links/batch`, which ID generator does not have.") &&
      enMd.includes("Alice shortens a link") &&
      enMd.includes("out of date"),
  )
  const frMd = designMarkdown(docs.find((d) => d.nodeId === "urlStore")!, { locale: "fr", canvas: lld })
  check("markdown: French headings", frMd.includes("## Présentation") && frMd.includes("Hypothèse :") && frMd.includes("| Champ | Type | Obligatoire | Notes |"))
  check("markdown: inconsistency wording per language", inconsistencyText(shortenDoc.inconsistencies[0], "fr").startsWith("Appelle"))
  const flowsMd = flowsMarkdown(flowSet, { locale: "en", canvas: lld })
  check("markdown: flows table with the unconnected step marked", flowsMd.includes("## Bob opens his short link") && flowsMd.includes("no connection on the canvas"))
  const everything = allDesignsMarkdown("Link shortener", docs.map((design) => ({ design })), flowSet, { locale: "en", canvas: lld })
  check("markdown: whole export has every component and the flows", docs.every((d) => everything.includes(`## ${d.name} (`)) && everything.includes("## Flows") && everything.startsWith("# Link shortener — Low-level design"))
  const removedMd = designMarkdown(shortenDoc, { locale: "en", canvas: null, state: "removed" })
  check("markdown: removed component noted, names kept from the designs", removedMd.includes("no longer on the canvas") && removedMd.includes("| idGenerator |"))

  // --- Play mode (decision L4) ----------------------------------------------------
  const playable = designedPlayFlows(flowSet?.flows ?? [], canvas.edges)
  const bob = playable.find((flow) => flow.id === "designed:bob-opens-his-short-link")
  check("play: every designed flow with a connection plays", playable.length === (flowSet?.flows.length ?? 0))
  check(
    "play: steps on their connections, travel direction kept, responses back",
    !!bob &&
      bob.steps.every((step) => canvas.edges.some((edge) => edge.id === step.edgeId)) &&
      bob.steps.every((step, index) => step.number === index + 1) &&
      bob.steps.some((step) => step.back === true) &&
      bob.steps.every((step) => {
        const edge = canvas.edges.find((item) => item.id === step.edgeId)!
        return step.reversed ? edge.source === step.target : edge.source === step.source
      }),
  )
  check("play: messages per played step", !!bob && bob.designed?.messages.length === bob.steps.length && bob.designed.name === "Bob opens his short link")
  const unlinked = designedPlayFlows(
    (flowSet?.flows ?? []).map((flow) => relinkFlow(flow, lldCanvasOf(canvas.nodes, fewerEdges))),
    fewerEdges,
  )
  check("play: steps without a connection skipped and counted", unlinked.some((flow) => (flow.designed?.skipped ?? 0) > 0))

  // --- Build pack designs (decision L5) --------------------------------------------
  const latestRefs = first.saved.map((item) => ({ record: { basisHash: item.basisHash }, doc: item.doc }))
  const packDesigns = packDesignsOf(canvas.nodes, canvas.edges, latestRefs, flowSet)
  check("pack: designs of the canvas, in canvas order, up to date", !!packDesigns && packDesigns.items.length === docs.length && packDesigns.items.every((item) => !item.stale))
  const renamedTech = canvas.nodes.map((node) => (node.id === "urlCache" && isComponentNode(node) ? { ...node, data: { ...node.data, tech: "memcached" } } : node))
  const stalePack = packDesignsOf(renamedTech, canvas.edges, latestRefs, flowSet)
  check("pack: a changed component's design is out of date", stalePack?.items.find((item) => item.doc.nodeId === "urlCache")?.stale === true)
  const withoutStore = packDesignsOf(canvas.nodes.filter((node) => node.id !== "urlStore"), canvas.edges, latestRefs, flowSet)
  check("pack: a removed component's design is left out", !!withoutStore && withoutStore.items.every((item) => item.doc.nodeId !== "urlStore"))
  check("pack: no designs, no pack designs", packDesignsOf(canvas.nodes, canvas.edges, [], null) === null)
  const twoDesigned = packDesignsOf(canvas.nodes, canvas.edges, latestRefs.slice(0, 2), flowSet)
  check("pack: undesigned components listed by name", !!twoDesigned && undesignedComponentNames(twoDesigned.canvas, twoDesigned).length === designableComponents(twoDesigned.canvas).length - 2)

  console.log(`${passes} checks passed${failures ? `, ${failures} failed` : ""}.`)
  if (failures) process.exit(1)
}

if (process.argv.includes("--print")) void printSample()
else void main()

/** `--print`: one generated design as Markdown, for a manual look. */
async function printSample() {
  const canvas = urlShortener("fr")
  const r = await run({ locale: "fr", canvas, nodeIds: componentIds(canvas), script: {} })
  await r.promise
  const lld = lldCanvasOf(canvas.nodes, canvas.edges)
  console.log(allDesignsMarkdown("Raccourcisseur", r.saved.map((s) => ({ design: s.doc })), r.flowSet(), { locale: "fr", canvas: lld }))
}
