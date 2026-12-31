import type { Locale } from "@/lib/i18n/config"
import type { LldCanvas } from "@/lib/lld/canvas"
import type {
  ComponentDesignDoc,
  DesignField,
  DesignFlow,
  DesignFlowSet,
  DesignInconsistency,
} from "@/lib/lld/schema"
import { technologyName } from "@/lib/technologies"

// Low-level designs as Markdown (spec 53): one component, or every component
// and the flows in one file. Used by the export routes and the build pack.
// Files, not UI: the wording lives here, per language, like the build pack's
// markers. Identifiers stay in English; headings follow the language.

interface Wording {
  title: string
  overview: string
  responsibilities: string
  endpoints: string
  eventsConsumed: string
  eventsPublished: string
  calls: string
  dataAccess: string
  trigger: string
  scaling: string
  failure: string
  entities: string
  primaryKey: string
  indexes: string
  relations: string
  accessPatterns: string
  cacheKeys: string
  storagePaths: string
  retention: string
  messages: string
  delivery: string
  retries: string
  deadLetter: string
  routes: string
  healthChecks: string
  tls: string
  caching: string
  limits: string
  screens: string
  localState: string
  operations: string
  authentication: string
  failureHandling: string
  callbacks: string
  secrets: string
  assumptions: string
  assumed: string
  openQuestions: string
  inconsistencies: string
  flows: string
  flowsOf: string
  noConnection: string
  removed: string
  outOfDate: string
  columns: {
    field: string
    type: string
    required: string
    notes: string
    yes: string
    no: string
    method: string
    path: string
    auth: string
    summary: string
    status: string
    meaning: string
    target: string
    endpoint: string
    purpose: string
    store: string
    entity: string
    mode: string
    pattern: string
    event: string
    topic: string
    handling: string
    when: string
    who: string
    query: string
    frequency: string
    key: string
    value: string
    ttl: string
    invalidation: string
    contents: string
    match: string
    from: string
    to: string
    message: string
    response: string
    step: string
    producers: string
    consumers: string
    orderingKey: string
    usedBy: string
    name: string
    unique: string
  }
  request: string
  responseFields: string
  errors: string
  idempotency: string
  types: Record<ComponentDesignDoc["designType"], string>
  inconsistency: (item: DesignInconsistency) => string
}

const EN: Wording = {
  title: "Low-level design",
  overview: "Overview",
  responsibilities: "Responsibilities",
  endpoints: "API",
  eventsConsumed: "Events consumed",
  eventsPublished: "Events published",
  calls: "Calls",
  dataAccess: "Data access",
  trigger: "Trigger",
  scaling: "Scaling",
  failure: "Failure behaviour",
  entities: "Data",
  primaryKey: "Primary key",
  indexes: "Indexes",
  relations: "Relations",
  accessPatterns: "Access patterns",
  cacheKeys: "Cache keys",
  storagePaths: "Storage paths",
  retention: "Retention",
  messages: "Messages",
  delivery: "Delivery",
  retries: "Retries",
  deadLetter: "Dead letters",
  routes: "Routing rules",
  healthChecks: "Health checks",
  tls: "TLS",
  caching: "Caching",
  limits: "Limits",
  screens: "Screens",
  localState: "Local state",
  operations: "Operations",
  authentication: "Authentication",
  failureHandling: "Failure handling",
  callbacks: "Callbacks",
  secrets: "Secrets (names only)",
  assumptions: "Assumptions",
  assumed: "Assumed:",
  openQuestions: "Open questions",
  inconsistencies: "Inconsistencies",
  flows: "Flows",
  flowsOf: "Takes part in",
  noConnection: "no connection on the canvas",
  removed: "This component is no longer on the canvas.",
  outOfDate: "This design is out of date: the component changed on the canvas since it was designed.",
  columns: {
    field: "Field",
    type: "Type",
    required: "Required",
    notes: "Notes",
    yes: "yes",
    no: "no",
    method: "Method",
    path: "Path",
    auth: "Auth",
    summary: "Summary",
    status: "Status",
    meaning: "Meaning",
    target: "Target",
    endpoint: "Endpoint",
    purpose: "Purpose",
    store: "Store",
    entity: "Entity",
    mode: "Mode",
    pattern: "Pattern",
    event: "Event",
    topic: "Topic",
    handling: "Handling",
    when: "When",
    who: "Who",
    query: "Query",
    frequency: "Frequency",
    key: "Key",
    value: "Value",
    ttl: "TTL",
    invalidation: "Invalidation",
    contents: "Contents",
    match: "Match",
    from: "From",
    to: "To",
    message: "Message",
    response: "Response",
    step: "#",
    producers: "Producers",
    consumers: "Consumers",
    orderingKey: "Ordering key",
    usedBy: "Used by",
    name: "Name",
    unique: "Unique",
  },
  request: "Request",
  responseFields: "Response",
  errors: "Errors",
  idempotency: "Idempotency",
  types: {
    service: "service",
    data: "data store",
    messaging: "messaging",
    edge: "edge",
    client: "client",
    integration: "integration",
  },
  inconsistency: (item) => {
    const v = item.values
    switch (item.code) {
      case "unknownEndpoint":
        return `Calls \`${v.endpoint}\`, which ${v.target} does not have.`
      case "unknownEntity":
        return `Uses \`${v.entity}\`, which ${v.store} does not define.`
      case "unknownEvent":
        return `Uses the event \`${v.event}\`, which ${v.topic} does not carry.`
      case "unknownComponent":
        return `Refers to \`${v.ref}\`, which is not a component on the canvas.`
      case "noConnection":
        return `Talks to ${v.target}, but the canvas has no connection between them.`
      case "stepNoConnection":
        return `Flow "${v.flow}": ${v.from} → ${v.to} has no connection on the canvas.`
      case "unknownFieldType":
        return `\`${v.field}\` has the type \`${v.type}\`, outside the field types.`
    }
  },
}

const FR: Wording = {
  title: "Conception détaillée",
  overview: "Présentation",
  responsibilities: "Responsabilités",
  endpoints: "API",
  eventsConsumed: "Événements consommés",
  eventsPublished: "Événements publiés",
  calls: "Appels",
  dataAccess: "Accès aux données",
  trigger: "Déclenchement",
  scaling: "Montée en charge",
  failure: "Comportement en cas de panne",
  entities: "Données",
  primaryKey: "Clé primaire",
  indexes: "Index",
  relations: "Relations",
  accessPatterns: "Modèles d'accès",
  cacheKeys: "Clés de cache",
  storagePaths: "Chemins de stockage",
  retention: "Rétention",
  messages: "Messages",
  delivery: "Livraison",
  retries: "Nouvelles tentatives",
  deadLetter: "Messages en échec",
  routes: "Règles de routage",
  healthChecks: "Contrôles de santé",
  tls: "TLS",
  caching: "Cache",
  limits: "Limites",
  screens: "Écrans",
  localState: "État local",
  operations: "Opérations",
  authentication: "Authentification",
  failureHandling: "Gestion des pannes",
  callbacks: "Rappels",
  secrets: "Secrets (noms seulement)",
  assumptions: "Hypothèses",
  assumed: "Hypothèse :",
  openQuestions: "Questions ouvertes",
  inconsistencies: "Incohérences",
  flows: "Flux",
  flowsOf: "Participe à",
  noConnection: "aucune connexion sur le canevas",
  removed: "Ce composant n'est plus sur le canevas.",
  outOfDate: "Cette conception n'est plus à jour : le composant a changé sur le canevas depuis.",
  columns: {
    field: "Champ",
    type: "Type",
    required: "Obligatoire",
    notes: "Notes",
    yes: "oui",
    no: "non",
    method: "Méthode",
    path: "Chemin",
    auth: "Accès",
    summary: "Résumé",
    status: "Statut",
    meaning: "Signification",
    target: "Cible",
    endpoint: "Point d'accès",
    purpose: "Rôle",
    store: "Stockage",
    entity: "Entité",
    mode: "Mode",
    pattern: "Modèle",
    event: "Événement",
    topic: "Sujet",
    handling: "Traitement",
    when: "Quand",
    who: "Qui",
    query: "Requête",
    frequency: "Fréquence",
    key: "Clé",
    value: "Valeur",
    ttl: "TTL",
    invalidation: "Invalidation",
    contents: "Contenu",
    match: "Correspondance",
    from: "De",
    to: "Vers",
    message: "Message",
    response: "Réponse",
    step: "#",
    producers: "Producteurs",
    consumers: "Consommateurs",
    orderingKey: "Clé d'ordre",
    usedBy: "Utilisé par",
    name: "Nom",
    unique: "Unique",
  },
  request: "Requête",
  responseFields: "Réponse",
  errors: "Erreurs",
  idempotency: "Idempotence",
  types: {
    service: "service",
    data: "stockage de données",
    messaging: "messagerie",
    edge: "bordure réseau",
    client: "client",
    integration: "intégration",
  },
  inconsistency: (item) => {
    const v = item.values
    switch (item.code) {
      case "unknownEndpoint":
        return `Appelle \`${v.endpoint}\`, que ${v.target} n'a pas.`
      case "unknownEntity":
        return `Utilise \`${v.entity}\`, que ${v.store} ne définit pas.`
      case "unknownEvent":
        return `Utilise l'événement \`${v.event}\`, que ${v.topic} ne transporte pas.`
      case "unknownComponent":
        return `Fait référence à \`${v.ref}\`, qui n'est pas un composant du canevas.`
      case "noConnection":
        return `Échange avec ${v.target}, mais le canevas n'a aucune connexion entre eux.`
      case "stepNoConnection":
        return `Flux « ${v.flow} » : ${v.from} → ${v.to} n'a aucune connexion sur le canevas.`
      case "unknownFieldType":
        return `\`${v.field}\` a le type \`${v.type}\`, hors des types de champs.`
    }
  },
}

const WORDING: Record<Locale, Wording> = { en: EN, fr: FR }

/** The wording of an inconsistency in a file's language. */
export function inconsistencyText(item: DesignInconsistency, locale: Locale): string {
  return WORDING[locale].inconsistency(item)
}

function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim() || "—"
}

function code(text: string): string {
  const value = text.replace(/\s+/g, " ").trim()
  return value ? `\`${value.replace(/`/g, "'").replace(/\|/g, "\\|")}\`` : "—"
}

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) return ""
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n")
}

function list(items: readonly string[]): string {
  return items.filter((item) => item.trim()).map((item) => `- ${item.trim()}`).join("\n")
}

function fieldsTable(fields: readonly DesignField[], w: Wording): string {
  return table(
    [w.columns.field, w.columns.type, w.columns.required, w.columns.notes],
    fields.map((field) => [code(field.name), code(field.type), field.required ? w.columns.yes : w.columns.no, cell(field.notes)]),
  )
}

function section(heading: string, body: string, level = 3): string {
  const content = body.trim()
  return content ? `${"#".repeat(level)} ${heading}\n\n${content}` : ""
}

function join(parts: readonly string[]): string {
  return parts.filter((part) => part.trim()).join("\n\n")
}

interface NameLookup {
  name: (id: string) => string
}

function lookupOf(canvas: LldCanvas | null, designs: readonly ComponentDesignDoc[]): NameLookup {
  const names = new Map(designs.map((design) => [design.nodeId, design.name]))
  return {
    name: (id) => canvas?.components.get(id)?.name ?? names.get(id) ?? id,
  }
}

function contentMarkdown(design: ComponentDesignDoc, w: Wording, names: NameLookup, level: number): string {
  const h = level
  switch (design.designType) {
    case "service": {
      const c = design.content
      const endpoints = c.endpoints.map((endpoint) =>
        join([
          `${"#".repeat(h + 1)} ${code(`${endpoint.method} ${endpoint.path}`)}`,
          [endpoint.summary.trim(), endpoint.auth.trim() ? `${w.columns.auth}: ${endpoint.auth.trim()}` : ""]
            .filter(Boolean)
            .join("\n\n"),
          endpoint.request.length > 0 ? `**${w.request}**\n\n${fieldsTable(endpoint.request, w)}` : "",
          endpoint.response.length > 0 ? `**${w.responseFields}**\n\n${fieldsTable(endpoint.response, w)}` : "",
          table(
            [w.columns.status, w.columns.meaning],
            endpoint.statusCodes.map((status) => [String(status.code), cell(status.meaning)]),
          ),
          endpoint.errors.length > 0 ? `**${w.errors}**\n\n${list(endpoint.errors)}` : "",
          endpoint.idempotency.trim() ? `**${w.idempotency}**: ${endpoint.idempotency.trim()}` : "",
        ]),
      )
      return join([
        section(w.responsibilities, list(c.responsibilities), h),
        section(w.endpoints, join(endpoints), h),
        section(
          w.eventsConsumed,
          table(
            [w.columns.event, w.columns.topic, w.columns.handling],
            c.eventsConsumed.map((e) => [code(e.event), cell(names.name(e.topic)), cell(e.handling)]),
          ),
          h,
        ),
        section(
          w.eventsPublished,
          table(
            [w.columns.event, w.columns.topic, w.columns.when],
            c.eventsPublished.map((e) => [code(e.event), cell(names.name(e.topic)), cell(e.when)]),
          ),
          h,
        ),
        section(
          w.calls,
          table(
            [w.columns.target, w.columns.endpoint, w.columns.purpose],
            c.calls.map((call) => [cell(names.name(call.target)), code(call.endpoint), cell(call.purpose)]),
          ),
          h,
        ),
        section(
          w.dataAccess,
          table(
            [w.columns.store, w.columns.entity, w.columns.mode, w.columns.pattern],
            c.dataAccess.map((a) => [cell(names.name(a.store)), code(a.entity), a.mode, cell(a.pattern)]),
          ),
          h,
        ),
        section(w.trigger, c.trigger, h),
        section(w.scaling, c.scaling, h),
        section(w.failure, c.failure, h),
      ])
    }
    case "data": {
      const c = design.content
      const entities = c.entities.map((entity) =>
        join([
          `${"#".repeat(h + 1)} ${code(entity.name)}`,
          entity.notes.trim(),
          fieldsTable(entity.fields, w),
          entity.primaryKey.length > 0 ? `**${w.primaryKey}**: ${entity.primaryKey.map(code).join(", ")}` : "",
          entity.indexes.length > 0
            ? `**${w.indexes}**\n\n${table(
                [w.columns.name, w.columns.field, w.columns.unique],
                entity.indexes.map((index) => [
                  code(index.name),
                  index.fields.map(code).join(", "),
                  index.unique ? w.columns.yes : w.columns.no,
                ]),
              )}`
            : "",
          entity.relations.length > 0
            ? `**${w.relations}**\n\n${list(entity.relations.map((r) => `${code(r.field)} → ${code(r.references)}`))}`
            : "",
        ]),
      )
      return join([
        section(w.entities, join(entities), h),
        section(
          w.accessPatterns,
          table(
            [w.columns.who, w.columns.query, w.columns.frequency],
            c.accessPatterns.map((p) => [cell(names.name(p.who)), cell(p.query), cell(p.frequency)]),
          ),
          h,
        ),
        section(
          w.cacheKeys,
          table(
            [w.columns.key, w.columns.value, w.columns.ttl, w.columns.invalidation],
            c.cacheKeys.map((k) => [code(k.pattern), cell(k.value), cell(k.ttl), cell(k.invalidation)]),
          ),
          h,
        ),
        section(
          w.storagePaths,
          table([w.columns.path, w.columns.contents], c.storagePaths.map((p) => [code(p.pattern), cell(p.contents)])),
          h,
        ),
        section(w.retention, c.retention, h),
      ])
    }
    case "messaging": {
      const c = design.content
      const messages = c.messages.map((message) =>
        join([
          `${"#".repeat(h + 1)} ${code(message.name)}`,
          fieldsTable(message.fields, w),
          list([
            message.producers.length > 0 ? `${w.columns.producers}: ${message.producers.map(names.name).join(", ")}` : "",
            message.consumers.length > 0 ? `${w.columns.consumers}: ${message.consumers.map(names.name).join(", ")}` : "",
            message.orderingKey.trim() ? `${w.columns.orderingKey}: ${code(message.orderingKey)}` : "",
          ]),
        ]),
      )
      return join([
        section(w.messages, join(messages), h),
        section(w.delivery, c.delivery, h),
        section(w.retries, c.retries, h),
        section(w.deadLetter, c.deadLetter, h),
      ])
    }
    case "edge": {
      const c = design.content
      return join([
        section(
          w.routes,
          table(
            [w.columns.match, w.columns.target, w.columns.notes],
            c.routes.map((r) => [code(r.match), cell(names.name(r.target)), cell(r.notes)]),
          ),
          h,
        ),
        section(w.healthChecks, list(c.healthChecks), h),
        section(w.tls, c.tls, h),
        section(w.caching, list(c.caching), h),
        section(w.limits, list(c.limits), h),
      ])
    }
    case "client": {
      const c = design.content
      const screens = c.screens.map((screen) =>
        join([
          `${"#".repeat(h + 1)} ${screen.name.trim() || "—"}`,
          screen.purpose.trim(),
          table(
            [w.columns.target, w.columns.endpoint],
            screen.calls.map((call) => [cell(names.name(call.target)), code(call.endpoint)]),
          ),
        ]),
      )
      return join([section(w.screens, join(screens), h), section(w.localState, list(c.localState), h)])
    }
    case "integration": {
      const c = design.content
      return join([
        section(
          w.operations,
          table(
            [w.columns.name, w.columns.purpose, w.columns.usedBy],
            c.operations.map((o) => [code(o.name), cell(o.purpose), cell(o.usedBy.map(names.name).join(", "))]),
          ),
          h,
        ),
        section(w.authentication, c.authentication, h),
        section(w.limits, list(c.limits), h),
        section(w.failureHandling, c.failureHandling, h),
        section(
          w.callbacks,
          table(
            [w.columns.name, w.columns.target, w.columns.endpoint, w.columns.purpose],
            c.callbacks.map((cb) => [code(cb.name), cell(names.name(cb.target)), code(cb.endpoint), cell(cb.purpose)]),
          ),
          h,
        ),
        section(w.secrets, list(c.secrets.map(code)), h),
      ])
    }
  }
}

export interface DesignMarkdownOptions {
  locale: Locale
  /** The live canvas, for component names; null to use the names saved in the designs. */
  canvas?: LldCanvas | null
  /** The project's flows, to list those the component takes part in. */
  flows?: DesignFlowSet | null
  /** Shown under the title. */
  state?: "fresh" | "stale" | "removed"
  /** Heading level of the component's title (1 alone, 2 inside a whole export). */
  level?: number
  /** Other designs, for names of components no longer on the canvas. */
  designs?: readonly ComponentDesignDoc[]
}

/** One component's design as Markdown. */
export function designMarkdown(design: ComponentDesignDoc, options: DesignMarkdownOptions): string {
  const w = WORDING[options.locale]
  const level = options.level ?? 1
  const names = lookupOf(options.canvas ?? null, options.designs ?? [design])
  const tech = design.tech ? ` · ${technologyName(design.tech)}` : ""
  const flows = (options.flows?.flows ?? []).filter((flow) =>
    flow.steps.some((step) => step.from === design.nodeId || step.to === design.nodeId),
  )
  return `${join([
    `${"#".repeat(level)} ${design.name} (${w.types[design.designType]}${tech})`,
    options.state === "stale" ? `> ${w.outOfDate}` : options.state === "removed" ? `> ${w.removed}` : "",
    section(w.overview, design.summary, level + 1),
    contentMarkdown(design, w, names, level + 1),
    section(w.assumptions, list(design.assumptions.map((line) => `${w.assumed} ${line}`)), level + 1),
    section(w.openQuestions, list(design.openQuestions), level + 1),
    section(w.inconsistencies, list(design.inconsistencies.map(w.inconsistency)), level + 1),
    section(w.flowsOf, list(flows.map((flow) => flow.name)), level + 1),
  ])}\n`
}

/** One flow as a numbered table. */
function flowMarkdown(flow: DesignFlow, w: Wording, names: NameLookup, level: number): string {
  return join([
    `${"#".repeat(level)} ${flow.name}`,
    table(
      [w.columns.step, w.columns.from, w.columns.to, w.columns.message, w.columns.response, w.columns.notes],
      flow.steps.map((step, index) => [
        String(index + 1),
        cell(names.name(step.from)),
        cell(names.name(step.to)),
        code(step.message),
        step.response ? code(step.response) : "—",
        cell([step.note ?? "", step.edgeId === null ? `⚠ ${w.noConnection}` : ""].filter(Boolean).join(" · ")),
      ]),
    ),
  ])
}

/** The project's flows as Markdown. */
export function flowsMarkdown(
  set: DesignFlowSet | null,
  options: { locale: Locale; canvas?: LldCanvas | null; designs?: readonly ComponentDesignDoc[]; level?: number },
): string {
  const w = WORDING[options.locale]
  const level = options.level ?? 1
  const names = lookupOf(options.canvas ?? null, options.designs ?? [])
  const flows = set?.flows ?? []
  return `${join([`${"#".repeat(level)} ${w.flows}`, ...flows.map((flow) => flowMarkdown(flow, w, names, level + 1))])}\n`
}

/** Every component and the flows in one file. */
export function allDesignsMarkdown(
  projectName: string,
  designs: ReadonlyArray<{ design: ComponentDesignDoc; state?: "fresh" | "stale" | "removed" }>,
  set: DesignFlowSet | null,
  options: { locale: Locale; canvas?: LldCanvas | null },
): string {
  const w = WORDING[options.locale]
  const docs = designs.map((item) => item.design)
  return `${join([
    `# ${projectName} — ${w.title}`,
    ...designs.map((item) =>
      designMarkdown(item.design, { ...options, flows: set, state: item.state, level: 2, designs: docs }).trimEnd(),
    ),
    set && set.flows.length > 0 ? flowsMarkdown(set, { ...options, designs: docs, level: 2 }).trimEnd() : "",
  ])}\n`
}
