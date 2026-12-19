/**
 * Generates `lib/generated/tech-icons.ts` (spec 48): the full-color icon of
 * every catalog technology that has one.
 *
 * - Logos: SVG Logos (`@iconify-json/logos`, CC0-1.0), square variants only.
 *   A logo wider than `MAX_RATIO` (a wordmark) is skipped: the node keeps the
 *   simple-icons glyph.
 * - Cloud services: the vendors' official architecture icons, unmodified,
 *   read from the extracted packages in the folder given as the first
 *   argument (AWS Architecture Icons, Azure Public Service Icons, Google
 *   Cloud core and product icons). Files are found by name anywhere in it.
 *
 * Every SVG is optimized by svgo (shapes unchanged), its styles inlined and
 * its IDs and classes prefixed per icon, then checked: no scripts, event
 * handlers, foreign objects, images or external references.
 *
 * A cloud service whose package is not in the folder keeps the icon
 * generated before, so adding one service needs only its vendor's package.
 *
 *   npx tsx scripts/generate-tech-icons.ts <folder with the cloud packages>
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import logos from "@iconify-json/logos/icons.json"
import { optimize } from "svgo"

import { contrastRatio } from "@/lib/brand-colors"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import { TECHNOLOGIES } from "@/lib/technologies"

/** SVG Logos icon of each technology. */
const LOGO_NAMES: Record<string, string> = {
  react: "react",
  nextjs: "nextjs-icon",
  vue: "vue",
  ios: "apple",
  android: "android-icon",
  flutter: "flutter-icon",
  electron: "electron",
  cloudflare: "cloudflare-icon",
  fastly: "fastly",
  kong: "kong-icon",
  nginx: "nginx",
  envoy: "envoy-icon",
  nodejs: "nodejs-icon",
  go: "go",
  python: "python",
  java: "java",
  "spring-boot": "spring-icon",
  dotnet: "dotnet",
  "cloudflare-workers": "cloudflare-workers-icon",
  kubernetes: "kubernetes",
  docker: "docker-icon",
  temporal: "temporal-icon",
  airflow: "airflow-icon",
  postgresql: "postgresql",
  mysql: "mysql-icon",
  mariadb: "mariadb-icon",
  sqlite: "sqlite",
  mongodb: "mongodb-icon",
  cassandra: "cassandra",
  neo4j: "neo4j",
  redis: "redis",
  memcached: "memcached",
  elasticsearch: "elasticsearch",
  opensearch: "opensearch-icon",
  meilisearch: "meilisearch",
  snowflake: "snowflake-icon",
  clickhouse: "clickhouse-icon",
  kafka: "kafka-icon",
  rabbitmq: "rabbitmq-icon",
  nats: "nats-icon",
  auth0: "auth0-icon",
  clerk: "clerk-icon",
  okta: "okta-icon",
  vault: "vault-icon",
  prometheus: "prometheus",
  grafana: "grafana",
  datadog: "datadog-icon",
  "new-relic": "new-relic-icon",
  sentry: "sentry-icon",
  opentelemetry: "opentelemetry-icon",
  splunk: "splunk",
  launchdarkly: "launchdarkly-icon",
  stripe: "stripe",
  paypal: "paypal",
  adyen: "adyen",
  twilio: "twilio-icon",
  sendgrid: "sendgrid-icon",
  mailgun: "mailgun-icon",
  resend: "resend-icon",
  openai: "openai-icon",
  anthropic: "anthropic-icon",
  gemini: "google-gemini-icon",
}

/** Official icon file of each cloud service. */
const CLOUD_FILES: Record<string, string> = {
  route53: "Arch_Amazon-Route-53_48.svg",
  cloudfront: "Arch_Amazon-CloudFront_48.svg",
  "aws-alb": "Arch_Elastic-Load-Balancing_48.svg",
  "aws-api-gateway": "Arch_Amazon-API-Gateway_48.svg",
  lambda: "Arch_AWS-Lambda_48.svg",
  "ecs-fargate": "Arch_AWS-Fargate_48.svg",
  dynamodb: "Arch_Amazon-DynamoDB_48.svg",
  rds: "Arch_Amazon-RDS_48.svg",
  elasticache: "Arch_Amazon-ElastiCache_48.svg",
  s3: "Arch_Amazon-Simple-Storage-Service_48.svg",
  sqs: "Arch_Amazon-Simple-Queue-Service_48.svg",
  sns: "Arch_Amazon-Simple-Notification-Service_48.svg",
  kinesis: "Arch_Amazon-Kinesis-Data-Streams_48.svg",
  cognito: "Arch_Amazon-Cognito_48.svg",
  "aws-secrets-manager": "Arch_AWS-Secrets-Manager_48.svg",
  cloudwatch: "Arch_Amazon-CloudWatch_48.svg",
  "azure-front-door": "10073-icon-service-Front-Door-and-CDN-Profiles.svg",
  "azure-application-gateway": "10076-icon-service-Application-Gateways.svg",
  "azure-api-management": "10042-icon-service-API-Management-Services.svg",
  "azure-app-service": "10035-icon-service-App-Services.svg",
  "azure-functions": "10029-icon-service-Function-Apps.svg",
  aks: "10023-icon-service-Kubernetes-Services.svg",
  "cosmos-db": "10121-icon-service-Azure-Cosmos-DB.svg",
  "azure-sql": "10130-icon-service-SQL-Database.svg",
  "azure-cache-redis": "10137-icon-service-Cache-Redis.svg",
  "azure-blob-storage": "10086-icon-service-Storage-Accounts.svg",
  "azure-service-bus": "10836-icon-service-Azure-Service-Bus.svg",
  "azure-event-hubs": "00039-icon-service-Event-Hubs.svg",
  "entra-external-id": "03425-icon-service-external-id.svg",
  "azure-key-vault": "10245-icon-service-Key-Vaults.svg",
  "azure-monitor": "00001-icon-service-Monitor.svg",
  bigquery: "BigQuery-512-color.svg",
  "cloud-run": "CloudRun-512-color-rgb.svg",
  "cloud-sql": "CloudSQL-512-color.svg",
  gcs: "Cloud_Storage-512-color.svg",
  gke: "GKE-512-color.svg",
  "cloud-cdn": "cloud_cdn.svg",
  "cloud-load-balancing": "cloud_load_balancing.svg",
  "cloud-functions": "cloud_functions.svg",
  firestore: "firestore.svg",
  memorystore: "memorystore.svg",
  "google-pubsub": "pubsub.svg",
  "gcp-api-gateway": "cloud_api_gateway.svg",
  "gcp-secret-manager": "secret_manager.svg",
  "cloud-monitoring": "cloud_monitoring.svg",
  "identity-platform": "identity_platform.svg",
}

/** Where each icon comes from, with its terms (also in `THIRD_PARTY_NOTICES.md`). */
const SOURCES = {
  "svg-logos": "SVG Logos (gilbarbara/logos via @iconify-json/logos), CC0-1.0",
  aws: "AWS Architecture Icons, package of 2026-07-31, used to create architecture diagrams (aws.amazon.com/architecture/icons)",
  azure: "Azure Public Service Icons V25, Microsoft terms: architectural diagrams, training materials, documentation (learn.microsoft.com/azure/architecture/icons)",
  gcp: "Google Cloud icons (core products and product icons), to reference Google Cloud products in architecture diagrams (cloud.google.com/icons)",
} as const

type Source = keyof typeof SOURCES

/** Wider than this (width / height), a logo is a wordmark: skipped. */
const MAX_RATIO = 1.8
/** The dark theme's hardest node fill (`lib/brand-colors.ts`). */
const DARK_REFERENCE = "#2a2e34"

function filesUnder(folder: string): Map<string, string> {
  const found = new Map<string, string>()
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (name.endsWith(".svg") && !found.has(name)) found.set(name, path)
    }
  }
  walk(folder)
  return found
}

/** Optimized, prefixed, checked SVG: its viewBox and inner markup. */
function clean(svg: string, prefix: string): { viewBox: string; body: string } {
  const { data } = optimize(svg, {
    multipass: true,
    plugins: [
      { name: "preset-default", params: { overrides: { inlineStyles: { onlyMatchedOnce: false } } } },
      "removeDimensions",
      "removeScripts",
      { name: "prefixIds", params: { prefix, delim: "-" } },
    ],
  })
  if (/<script|<foreignObject|<image|\son[a-z]+=|href="(?!#)|url\((?!#)/i.test(data)) {
    throw new Error(`${prefix}: unsafe SVG content`)
  }
  const viewBox = data.match(/viewBox="([^"]+)"/)?.[1]
  const body = data.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")
  if (!viewBox || !body) throw new Error(`${prefix}: no viewBox or no content`)
  return { viewBox, body }
}

/** The color used most (fills and gradient stops), as #rrggbb. */
function mainColor(body: string): string | null {
  const counts = new Map<string, number>()
  for (const match of body.matchAll(/(?:fill|stop-color)[=:]"?\s*(#[0-9a-f]{3,6})\b/gi)) {
    let hex = match[1].toLowerCase()
    if (hex.length === 4) hex = `#${[...hex.slice(1)].map((c) => c + c).join("")}`
    if (hex.length !== 7) continue
    counts.set(hex, (counts.get(hex) ?? 0) + 1)
  }
  let best: string | null = null
  for (const [hex, count] of counts) if (!best || count > counts.get(best)!) best = hex
  return best
}

const cloudFolder = process.argv[2]
if (!cloudFolder) throw new Error("Give the folder holding the extracted cloud icon packages")
const cloudFiles = filesUnder(cloudFolder)

const out: Record<string, { viewBox: string; body: string; source: Source; badge: boolean }> = {}
const skipped: string[] = []
for (const tech of TECHNOLOGIES) {
  let svg: string | null = null
  let source: Source | null = null
  if (tech.provider) {
    const file = CLOUD_FILES[tech.id]
    const path = file ? cloudFiles.get(file) : undefined
    const existing = TECH_ICONS[tech.id]
    if (!path && file && existing) {
      // Its package was not given this time: the icon generated before stays.
      out[tech.id] = { ...existing }
      continue
    }
    if (!path) throw new Error(`${tech.id}: official icon ${file ?? "(none mapped)"} not found`)
    svg = readFileSync(path, "utf8")
    source = tech.provider
  } else if (LOGO_NAMES[tech.id]) {
    const name = LOGO_NAMES[tech.id]
    const icon = (logos.icons as Record<string, { body: string; width?: number; height?: number }>)[name]
    if (!icon) throw new Error(`${tech.id}: no SVG Logos icon "${name}"`)
    const width = icon.width ?? logos.width ?? 256
    const height = icon.height ?? logos.height ?? 256
    if (width / height > MAX_RATIO) {
      skipped.push(`${tech.id} (wordmark ${width}×${height})`)
      continue
    }
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>`
    source = "svg-logos"
  }
  if (!svg || !source) continue
  const { viewBox, body } = clean(svg, `ti-${tech.id}`)
  // A shape without a color is black.
  const main = mainColor(body) ?? "#000000"
  const badge = contrastRatio(main, DARK_REFERENCE) < 3
  out[tech.id] = { viewBox, body, source, badge }
}

const lines = [
  "// Generated by scripts/generate-tech-icons.ts (spec 48). Do not edit.",
  "// Sources and terms: THIRD_PARTY_NOTICES.md.",
  "",
  `export const TECH_ICON_SOURCES = ${JSON.stringify(SOURCES, null, 2)} as const`,
  "",
  "export type TechIconSource = keyof typeof TECH_ICON_SOURCES",
  "",
  "export interface TechIcon {",
  "  viewBox: string",
  "  /** Inner SVG markup: optimized, IDs and classes prefixed, checked safe. */",
  "  body: string",
  "  source: TechIconSource",
  "  /** Its main color reads poorly on the dark node fills: drawn on a light badge there. */",
  "  badge: boolean",
  "}",
  "",
  `export const TECH_ICONS: Readonly<Record<string, TechIcon>> = ${JSON.stringify(out, null, 2)}`,
  "",
]
writeFileSync("lib/generated/tech-icons.ts", lines.join("\n"))
console.log(`${Object.keys(out).length} icons written; skipped: ${skipped.join(", ") || "none"}`)
