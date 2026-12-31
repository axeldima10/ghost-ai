import { z } from "zod"

import { connectionsBetween, type LldCanvas } from "@/lib/lld/canvas"
import {
  HTTP_METHODS,
  unknownFieldTypes,
  type ComponentDesignDoc,
  type DesignDraft,
  type DesignInconsistency,
  type DesignType,
} from "@/lib/lld/schema"

// Shared names across designs (spec 53): the contracts a multi-component run
// agrees on first, the names each existing design defines, and the check
// that every reference of a design resolves. A reference that does not
// resolve is never fixed silently: it is kept and listed as an
// inconsistency. Pure.

// ---------------------------------------------------------------------------
// Names

/** `POST /api/links/{code}/` → `post /api/links/{}`: method and path, parameters blanked. */
export function endpointKey(method: string, path: string): string {
  const normalized = path
    .trim()
    .replace(/\{[^}]*\}/g, "{}")
    .replace(/:[A-Za-z_][A-Za-z0-9_]*/g, "{}")
    .replace(/\/+$/, "")
    .toLowerCase()
  return `${method.trim().toUpperCase()} ${normalized || "/"}`
}

const METHOD_PATTERN = new RegExp(`^(${HTTP_METHODS.join("|")})\\s+(\\S+)`, "i")

/** A reference such as "POST /links" as `{ method, path }`, or null when it has no method. */
export function parseEndpointRef(text: string): { method: string; path: string } | null {
  const match = METHOD_PATTERN.exec(text.trim())
  return match ? { method: match[1].toUpperCase(), path: match[2] } : null
}

function nameKey(name: string): string {
  return name.trim().toLowerCase()
}

/** What a component offers to others: endpoints (or operations), entities (or keys, paths), events. */
export interface ComponentInterface {
  /** `endpointKey` of each endpoint; for integrations, operation names. */
  endpoints: Set<string>
  /** Endpoint paths and operation names, for references without a method. */
  operations: Set<string>
  /** Entity names, cache key patterns and storage paths. */
  entities: Set<string>
  events: Set<string>
}

function emptyInterface(): ComponentInterface {
  return { endpoints: new Set(), operations: new Set(), entities: new Set(), events: new Set() }
}

/** What a design defines for others to reference. */
export function interfaceOfDesign(design: ComponentDesignDoc): ComponentInterface {
  const found = emptyInterface()
  switch (design.designType) {
    case "service":
      for (const endpoint of design.content.endpoints) {
        found.endpoints.add(endpointKey(endpoint.method, endpoint.path))
        found.operations.add(nameKey(endpoint.path))
      }
      for (const event of design.content.eventsPublished) found.events.add(nameKey(event.event))
      break
    case "data":
      for (const entity of design.content.entities) found.entities.add(nameKey(entity.name))
      for (const key of design.content.cacheKeys) found.entities.add(nameKey(key.pattern))
      for (const path of design.content.storagePaths) found.entities.add(nameKey(path.pattern))
      break
    case "messaging":
      for (const message of design.content.messages) found.events.add(nameKey(message.name))
      break
    case "integration":
      for (const operation of design.content.operations) found.operations.add(nameKey(operation.name))
      break
    default:
      break
  }
  return found
}

// ---------------------------------------------------------------------------
// Contracts (step 1 of a multi-component run)

/** What the contracts call returns (no bounds: checked with code). */
export const contractsDraftSchema = z.object({
  entities: z.array(
    z.object({
      name: z.string().describe("entity name in English"),
      store: z.string().describe("component ID of the data store that owns it"),
    }),
  ),
  events: z.array(
    z.object({
      name: z.string().describe("event or message name in English"),
      topic: z.string().describe("component ID of the queue, stream or topic that carries it"),
    }),
  ),
  endpoints: z.array(
    z.object({
      service: z.string().describe("component ID of the service"),
      method: z.enum(HTTP_METHODS),
      path: z.string(),
    }),
  ),
})

export type ContractsDraft = z.output<typeof contractsDraftSchema>

/** The shared names a run designs with: checked, existing designs' names kept. */
export interface DesignContracts {
  entities: Array<{ name: string; store: string }>
  events: Array<{ name: string; topic: string }>
  endpoints: Array<{ service: string; method: string; path: string }>
}

export function emptyContracts(): DesignContracts {
  return { entities: [], events: [], endpoints: [] }
}

/** The names existing designs define, as contracts. */
export function contractsOfDesigns(designs: readonly ComponentDesignDoc[]): DesignContracts {
  const contracts = emptyContracts()
  for (const design of designs) {
    if (design.designType === "data") {
      for (const entity of design.content.entities) contracts.entities.push({ name: entity.name, store: design.nodeId })
    } else if (design.designType === "messaging") {
      for (const message of design.content.messages) contracts.events.push({ name: message.name, topic: design.nodeId })
    } else if (design.designType === "service") {
      for (const endpoint of design.content.endpoints) {
        contracts.endpoints.push({ service: design.nodeId, method: endpoint.method, path: endpoint.path })
      }
    }
  }
  return contracts
}

export interface ContractsCheck {
  contracts: DesignContracts
  /** English, for the model's second attempt. */
  problems: string[]
}

/**
 * Checks contracts with code: every owner is a component on the canvas with
 * the right design type (an entity's store is a data component, an event's
 * topic a messaging one, an endpoint's service a service), names are
 * unique per owner and events unique across topics. Wrong entries are
 * dropped and reported. The names existing designs define replace the
 * model's for their components.
 */
export function checkContracts(
  draft: ContractsDraft,
  canvas: LldCanvas,
  existing: readonly ComponentDesignDoc[],
): ContractsCheck {
  const problems: string[] = []
  const kept = contractsOfDesigns(existing)
  const designed = new Set(existing.map((design) => design.nodeId))

  const owner = (id: string, type: DesignType, what: string): boolean => {
    const component = canvas.components.get(id)
    if (!component) {
      problems.push(`${what} names "${id}", which is not a component on the canvas.`)
      return false
    }
    if (component.designType !== type) {
      problems.push(`${what} belongs to "${id}" (${component.name}), which is not a ${type} component.`)
      return false
    }
    return !designed.has(id)
  }

  const entityNames = new Set(kept.entities.map((entity) => `${entity.store}|${nameKey(entity.name)}`))
  for (const entity of draft.entities) {
    const name = entity.name.trim()
    if (!name) continue
    if (!owner(entity.store, "data", `Entity "${name}"`)) continue
    const key = `${entity.store}|${nameKey(name)}`
    if (entityNames.has(key)) {
      problems.push(`Entity "${name}" is listed twice for "${entity.store}".`)
      continue
    }
    entityNames.add(key)
    kept.entities.push({ name, store: entity.store })
  }

  const eventNames = new Set(kept.events.map((event) => nameKey(event.name)))
  for (const event of draft.events) {
    const name = event.name.trim()
    if (!name) continue
    if (!owner(event.topic, "messaging", `Event "${name}"`)) continue
    if (eventNames.has(nameKey(name))) {
      problems.push(`Event "${name}" is listed more than once; each event belongs to one topic.`)
      continue
    }
    eventNames.add(nameKey(name))
    kept.events.push({ name, topic: event.topic })
  }

  const endpointKeys = new Set(kept.endpoints.map((endpoint) => `${endpoint.service}|${endpointKey(endpoint.method, endpoint.path)}`))
  for (const endpoint of draft.endpoints) {
    const path = endpoint.path.trim()
    if (!path) continue
    if (!owner(endpoint.service, "service", `Endpoint "${endpoint.method} ${path}"`)) continue
    const key = `${endpoint.service}|${endpointKey(endpoint.method, path)}`
    if (endpointKeys.has(key)) {
      problems.push(`Endpoint "${endpoint.method} ${path}" is listed twice for "${endpoint.service}".`)
      continue
    }
    endpointKeys.add(key)
    kept.endpoints.push({ service: endpoint.service, method: endpoint.method, path })
  }

  return { contracts: kept, problems: problems.slice(0, 20) }
}

/** The interfaces the contracts promise, per component. */
function interfacesOfContracts(contracts: DesignContracts): Map<string, ComponentInterface> {
  const map = new Map<string, ComponentInterface>()
  const get = (id: string) => {
    let found = map.get(id)
    if (!found) {
      found = emptyInterface()
      map.set(id, found)
    }
    return found
  }
  for (const entity of contracts.entities) get(entity.store).entities.add(nameKey(entity.name))
  for (const event of contracts.events) get(event.topic).events.add(nameKey(event.name))
  for (const endpoint of contracts.endpoints) {
    get(endpoint.service).endpoints.add(endpointKey(endpoint.method, endpoint.path))
    get(endpoint.service).operations.add(nameKey(endpoint.path))
  }
  return map
}

/**
 * What each component offers, from its design when it has one, else from
 * the contracts. Components with neither are absent: references to them
 * cannot be checked yet.
 */
export function knownInterfaces(
  designs: readonly ComponentDesignDoc[],
  contracts: DesignContracts,
): Map<string, ComponentInterface> {
  const map = interfacesOfContracts(contracts)
  for (const design of designs) map.set(design.nodeId, interfaceOfDesign(design))
  return map
}

// ---------------------------------------------------------------------------
// Reference resolution

interface ResolveContext {
  canvas: LldCanvas
  interfaces: Map<string, ComponentInterface>
  /** The component being designed. */
  nodeId: string
}

function nameOf(canvas: LldCanvas, id: string): string {
  return canvas.components.get(id)?.name ?? id
}

/**
 * Every reference of a design checked against the canvas and the known
 * interfaces: components exist and are connected to this one, endpoints,
 * entities and events exist where the target defines them. Also flags field
 * types outside the vocabulary. Returns the inconsistencies, deduplicated.
 */
export function resolveReferences(
  type: DesignType,
  draft: DesignDraft,
  { canvas, interfaces, nodeId }: ResolveContext,
): DesignInconsistency[] {
  const found: DesignInconsistency[] = []
  const seen = new Set<string>()
  const add = (item: DesignInconsistency) => {
    const key = JSON.stringify(item)
    if (seen.has(key)) return
    seen.add(key)
    found.push(item)
  }

  /** The target exists and is connected; false when it does not exist. */
  const component = (id: string, connected = true): boolean => {
    if (!canvas.components.has(id)) {
      add({ code: "unknownComponent", values: { ref: id } })
      return false
    }
    if (connected && id !== nodeId && connectionsBetween(canvas, nodeId, id).length === 0) {
      add({ code: "noConnection", values: { target: nameOf(canvas, id) } })
    }
    return true
  }

  const endpoint = (target: string, ref: string) => {
    if (!component(target)) return
    const known = interfaces.get(target)
    if (!known) return
    const parsed = parseEndpointRef(ref)
    const ok = parsed
      ? known.endpoints.has(endpointKey(parsed.method, parsed.path)) || known.operations.has(nameKey(parsed.path))
      : known.operations.has(nameKey(ref)) ||
        [...known.endpoints].some((key) => key.endsWith(` ${nameKey(ref)}`))
    if (!ok && (known.endpoints.size > 0 || known.operations.size > 0)) {
      add({ code: "unknownEndpoint", values: { target: nameOf(canvas, target), endpoint: ref.trim() } })
    }
  }

  const entity = (store: string, name: string) => {
    if (!component(store)) return
    const known = interfaces.get(store)
    if (known && known.entities.size > 0 && !known.entities.has(nameKey(name))) {
      add({ code: "unknownEntity", values: { store: nameOf(canvas, store), entity: name.trim() } })
    }
  }

  const event = (topic: string, name: string) => {
    if (!component(topic)) return
    const known = interfaces.get(topic)
    if (known && known.events.size > 0 && !known.events.has(nameKey(name))) {
      add({ code: "unknownEvent", values: { topic: nameOf(canvas, topic), event: name.trim() } })
    }
  }

  switch (type) {
    case "service": {
      const content = (draft as DesignDraft<"service">).content
      for (const call of content.calls) endpoint(call.target, call.endpoint)
      for (const access of content.dataAccess) entity(access.store, access.entity)
      for (const consumed of content.eventsConsumed) event(consumed.topic, consumed.event)
      for (const published of content.eventsPublished) event(published.topic, published.event)
      break
    }
    case "data": {
      const content = (draft as DesignDraft<"data">).content
      for (const pattern of content.accessPatterns) component(pattern.who)
      break
    }
    case "messaging": {
      const content = (draft as DesignDraft<"messaging">).content
      for (const message of content.messages) {
        for (const id of [...message.producers, ...message.consumers]) component(id)
      }
      break
    }
    case "edge": {
      const content = (draft as DesignDraft<"edge">).content
      for (const route of content.routes) {
        // A route may target something outside the canvas (an origin URL): only canvas IDs are checked.
        if (canvas.components.has(route.target)) component(route.target)
      }
      break
    }
    case "client": {
      const content = (draft as DesignDraft<"client">).content
      for (const screen of content.screens) {
        for (const call of screen.calls) endpoint(call.target, call.endpoint)
      }
      break
    }
    case "integration": {
      const content = (draft as DesignDraft<"integration">).content
      for (const operation of content.operations) {
        for (const id of operation.usedBy) component(id)
      }
      for (const callback of content.callbacks) endpoint(callback.target, callback.endpoint)
      break
    }
  }

  for (const field of unknownFieldTypes(draft)) {
    add({ code: "unknownFieldType", values: { field: field.where, type: field.type } })
  }
  return found
}
