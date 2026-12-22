/**
 * Stacks of the starter templates (spec 51). A template marks each
 * replaceable component as a slot; a stack (cloud, back-end language,
 * front-end, data store) turns every slot into a catalog technology.
 * `npm run canvas:check` checks that every pair exists in the catalog.
 */

export const STACK_CLOUDS = ["aws", "azure", "gcp", "agnostic"] as const
export type StackCloud = (typeof STACK_CLOUDS)[number]

/** Product names: the same in every language ("agnostic" is translated). */
export const CLOUD_NAMES: Record<Exclude<StackCloud, "agnostic">, string> = {
  aws: "AWS",
  azure: "Azure",
  gcp: "Google Cloud",
}

/** Back-end languages, as catalog technology IDs. */
export const STACK_LANGUAGES = ["nodejs", "go", "spring-boot", "python", "dotnet"] as const
export type StackLanguage = (typeof STACK_LANGUAGES)[number]

/** Web front-ends, as catalog technology IDs. */
export const STACK_WEB = ["react", "nextjs", "vue"] as const
export type StackWeb = (typeof STACK_WEB)[number]

/** Mobile apps, as catalog technology IDs. */
export const STACK_MOBILE = ["ios", "android", "flutter"] as const
export type StackMobile = (typeof STACK_MOBILE)[number]

/** The main store, where a template has a real alternative. */
export const STACK_DATA = ["key-value", "relational"] as const
export type StackData = (typeof STACK_DATA)[number]

export interface TemplateStack {
  cloud: StackCloud
  language: StackLanguage
  web: StackWeb
  mobile: StackMobile
  data: StackData
}

/**
 * Infrastructure slots: one technology per cloud. HAProxy stands for the
 * cloud-agnostic load balancer (NGINX is a reverse proxy in the catalog).
 */
const CLOUD_SLOTS = {
  loadBalancer: { aws: "aws-alb", azure: "azure-application-gateway", gcp: "cloud-load-balancing", agnostic: "haproxy" },
  apiGateway: { aws: "aws-api-gateway", azure: "azure-api-management", gcp: "gcp-api-gateway", agnostic: "kong" },
  cdn: { aws: "cloudfront", azure: "azure-front-door", gcp: "cloud-cdn", agnostic: "cloudflare" },
  objectStore: { aws: "s3", azure: "azure-blob-storage", gcp: "gcs", agnostic: "minio" },
  keyValueStore: { aws: "dynamodb", azure: "cosmos-db", gcp: "firestore", agnostic: "cassandra" },
  relationalStore: { aws: "rds", azure: "azure-sql", gcp: "cloud-sql", agnostic: "postgresql" },
  cache: { aws: "elasticache", azure: "azure-cache-redis", gcp: "memorystore", agnostic: "redis" },
  queue: { aws: "sqs", azure: "azure-service-bus", gcp: "google-pubsub", agnostic: "rabbitmq" },
  stream: { aws: "kinesis", azure: "azure-event-hubs", gcp: "google-pubsub", agnostic: "kafka" },
  warehouse: { aws: "clickhouse", azure: "clickhouse", gcp: "bigquery", agnostic: "clickhouse" },
  serverless: { aws: "lambda", azure: "azure-functions", gcp: "cloud-functions", agnostic: "cloudflare-workers" },
  containers: { aws: "ecs-fargate", azure: "aks", gcp: "gke", agnostic: "kubernetes" },
  secrets: { aws: "aws-secrets-manager", azure: "azure-key-vault", gcp: "gcp-secret-manager", agnostic: "vault" },
  monitoring: { aws: "cloudwatch", azure: "azure-monitor", gcp: "cloud-monitoring", agnostic: "prometheus" },
  auth: { aws: "cognito", azure: "entra-external-id", gcp: "identity-platform", agnostic: "auth0" },
} as const satisfies Record<string, Record<StackCloud, string>>

export type CloudSlot = keyof typeof CLOUD_SLOTS

export const CLOUD_SLOT_IDS = Object.keys(CLOUD_SLOTS) as CloudSlot[]

/**
 * What a replaceable component is. `mainStore` follows the data choice: the
 * cloud's key-value store or its relational one.
 */
export type TemplateSlot = CloudSlot | "service" | "web" | "mobile" | "mainStore"

/** The technology of a slot in a stack. */
export function slotTechnology(slot: TemplateSlot, stack: TemplateStack): string {
  switch (slot) {
    case "service":
      return stack.language
    case "web":
      return stack.web
    case "mobile":
      return stack.mobile
    case "mainStore":
      return CLOUD_SLOTS[stack.data === "relational" ? "relationalStore" : "keyValueStore"][stack.cloud]
    default:
      return CLOUD_SLOTS[slot][stack.cloud]
  }
}

// ---------------------------------------------------------------------------
// Dialects

/** How a data store is spoken to; requests shown to the user depend on it. */
export const STORE_DIALECTS = ["sql", "dynamodb", "document", "wide-column"] as const
export type StoreDialect = (typeof STORE_DIALECTS)[number]

const TECH_DIALECTS: Readonly<Record<string, StoreDialect>> = {
  postgresql: "sql",
  mysql: "sql",
  mariadb: "sql",
  sqlite: "sql",
  "sql-server": "sql",
  cockroachdb: "sql",
  rds: "sql",
  "azure-sql": "sql",
  "cloud-sql": "sql",
  dynamodb: "dynamodb",
  "cosmos-db": "document",
  firestore: "document",
  mongodb: "document",
  cassandra: "wide-column",
}

/** The dialect of a technology; undefined for free text and everything else. */
export function dialectOf(tech: string | undefined): StoreDialect | undefined {
  return tech === undefined ? undefined : TECH_DIALECTS[tech]
}

/** A text that depends on the store: one variant per dialect. */
export type DialectText = Readonly<Partial<Record<StoreDialect, string>>>

/** The variant for `dialect`, else for `fallback`, else the first one. */
export function dialectVariant(
  text: DialectText,
  dialect: StoreDialect | undefined,
  fallback?: StoreDialect,
): string {
  return (
    (dialect && text[dialect]) ??
    (fallback && text[fallback]) ??
    Object.values(text)[0] ??
    ""
  )
}

/** How each store or broker is reached: an edge protocol ID or a short name. */
const TECH_PROTOCOLS: Readonly<Record<string, string>> = {
  dynamodb: "https",
  "cosmos-db": "https",
  firestore: "grpc",
  mongodb: "MongoDB",
  cassandra: "CQL",
  sqs: "https",
  kinesis: "https",
  "google-pubsub": "grpc",
  "azure-service-bus": "amqp",
  "azure-event-hubs": "amqp",
  rabbitmq: "amqp",
  kafka: "kafka",
  clickhouse: "https",
  bigquery: "https",
}

/**
 * The protocol used to talk to a store or broker, or undefined when it does
 * not depend on the product (a cache speaks Redis, a service HTTPS or gRPC).
 */
export function technologyProtocol(tech: string | undefined): string | undefined {
  if (tech === undefined) return undefined
  return TECH_PROTOCOLS[tech] ?? (dialectOf(tech) === "sql" ? "sql" : undefined)
}

// ---------------------------------------------------------------------------
// The remembered choice

const STORAGE_KEY = "ghost-template-stack"

function oneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return options.some((option) => option === value)
}

/** A stored stack, or null when it is missing a choice or holds an unknown one. */
export function parseTemplateStack(raw: string | null): TemplateStack | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== "object" || value === null) return null
  const { cloud, language, web, mobile, data } = value as Record<string, unknown>
  return oneOf(STACK_CLOUDS, cloud) &&
    oneOf(STACK_LANGUAGES, language) &&
    oneOf(STACK_WEB, web) &&
    oneOf(STACK_MOBILE, mobile) &&
    oneOf(STACK_DATA, data)
    ? { cloud, language, web, mobile, data }
    : null
}

/** The last stack chosen in this browser, or null (none, or storage blocked). */
export function readRememberedStack(): TemplateStack | null {
  try {
    return parseTemplateStack(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

export function rememberStack(stack: TemplateStack): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stack))
  } catch {
    // Storage is blocked or full: the next import starts from the default.
  }
}

/** Every technology a slot can become, for the checks. */
export function slotTechnologies(slot: TemplateSlot): readonly string[] {
  switch (slot) {
    case "service":
      return STACK_LANGUAGES
    case "web":
      return STACK_WEB
    case "mobile":
      return STACK_MOBILE
    case "mainStore":
      return [...Object.values(CLOUD_SLOTS.keyValueStore), ...Object.values(CLOUD_SLOTS.relationalStore)]
    default:
      return Object.values(CLOUD_SLOTS[slot])
  }
}
