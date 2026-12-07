import {
  siAdyen,
  siAnthropic,
  siAuth0,
  siCelery,
  siClerk,
  siClickhouse,
  siCloudflare,
  siCloudflareworkers,
  siCockroachlabs,
  siDatadog,
  siDocker,
  siDotnet,
  siElasticsearch,
  siElectron,
  siEnvoyproxy,
  siFastly,
  siFirebase,
  siFlutter,
  siGo,
  siGooglebigquery,
  siGooglecloudstorage,
  siGooglegemini,
  siGooglepubsub,
  siGrafana,
  siHaproxy,
  siIos,
  siKong,
  siKubernetes,
  siMailgun,
  siMariadb,
  siMeilisearch,
  siMinio,
  siMongodb,
  siMysql,
  siNatsdotio,
  siNeo4j,
  siNewrelic,
  siNextdotjs,
  siNginx,
  siNodedotjs,
  siOkta,
  siOpensearch,
  siPaypal,
  siPostgresql,
  siPrometheus,
  siPython,
  siRabbitmq,
  siReact,
  siRedis,
  siResend,
  siSentry,
  siSnowflake,
  siSplunk,
  siSpringboot,
  siSqlite,
  siStripe,
  siTemporal,
  siVault,
  type SimpleIcon,
} from "simple-icons"

import type { ComponentKind } from "@/types/canvas"

/**
 * The technology catalog (spec 37): common products a component can be built
 * with, each mapped to the kind it implements. A node stores the ID in
 * `tech`. Kept in one file so it is easy to audit.
 *
 * Logos come from `simple-icons` (one named import per logo, so only these
 * are bundled) and are drawn monochrome in the node's text color.
 * Nominative use only: a logo identifies the technology and never implies
 * endorsement. Only logos simple-icons publishes as CC0 (no `license` field,
 * or CC0-1.0) are used; `npm run canvas:check` enforces it. Products without
 * one show their name only: no logo in simple-icons (several AWS services,
 * OpenAI, Twilio, SendGrid, Memcached…), or a logo under other terms (Vue:
 * CC BY-NC-SA; Android, OpenTelemetry: CC BY; Kafka, Pulsar, Cassandra,
 * Airflow: Apache-2.0; Keycloak: Linux Foundation trademark terms).
 *
 * Product names are not translated. `aliases` add search terms.
 */
export interface TechnologyDefinition {
  id: string
  name: string
  kind: ComponentKind
  /** Monochrome logo; absent when simple-icons has none. */
  logo?: SimpleIcon
  aliases?: readonly string[]
}

export const TECHNOLOGIES: readonly TechnologyDefinition[] = [
  // Clients
  { id: "react", name: "React", kind: "web-app", logo: siReact, aliases: ["reactjs"] },
  { id: "nextjs", name: "Next.js", kind: "web-app", logo: siNextdotjs, aliases: ["next"] },
  { id: "vue", name: "Vue", kind: "web-app", aliases: ["vuejs"] },
  { id: "ios", name: "iOS", kind: "mobile-app", logo: siIos, aliases: ["iphone", "swift"] },
  { id: "android", name: "Android", kind: "mobile-app", aliases: ["kotlin"] },
  { id: "flutter", name: "Flutter", kind: "mobile-app", logo: siFlutter },
  { id: "electron", name: "Electron", kind: "desktop-app", logo: siElectron },
  // Edge and network
  { id: "route53", name: "Route 53", kind: "dns", aliases: ["aws"] },
  { id: "cloudflare", name: "Cloudflare", kind: "cdn", logo: siCloudflare },
  { id: "cloudfront", name: "CloudFront", kind: "cdn", aliases: ["aws"] },
  { id: "fastly", name: "Fastly", kind: "cdn", logo: siFastly },
  { id: "aws-alb", name: "AWS ALB", kind: "load-balancer", aliases: ["application load balancer", "elb"] },
  { id: "haproxy", name: "HAProxy", kind: "load-balancer", logo: siHaproxy },
  { id: "aws-api-gateway", name: "API Gateway", kind: "api-gateway", aliases: ["aws"] },
  { id: "kong", name: "Kong", kind: "api-gateway", logo: siKong },
  { id: "nginx", name: "NGINX", kind: "reverse-proxy", logo: siNginx },
  { id: "envoy", name: "Envoy", kind: "reverse-proxy", logo: siEnvoyproxy },
  // Compute
  { id: "nodejs", name: "Node.js", kind: "service", logo: siNodedotjs, aliases: ["node"] },
  { id: "go", name: "Go", kind: "service", logo: siGo, aliases: ["golang"] },
  { id: "python", name: "Python", kind: "service", logo: siPython, aliases: ["django", "fastapi", "flask"] },
  { id: "java", name: "Java", kind: "service", aliases: ["jvm"] },
  { id: "spring-boot", name: "Spring Boot", kind: "service", logo: siSpringboot, aliases: ["spring"] },
  { id: "dotnet", name: ".NET", kind: "service", logo: siDotnet, aliases: ["dotnet", "csharp", "c#"] },
  { id: "lambda", name: "Lambda", kind: "function", aliases: ["aws"] },
  { id: "cloudflare-workers", name: "Cloudflare Workers", kind: "function", logo: siCloudflareworkers },
  { id: "cloud-run", name: "Cloud Run", kind: "container", aliases: ["gcp", "google cloud"] },
  { id: "kubernetes", name: "Kubernetes", kind: "container", logo: siKubernetes, aliases: ["k8s"] },
  { id: "docker", name: "Docker", kind: "container", logo: siDocker },
  { id: "celery", name: "Celery", kind: "worker", logo: siCelery },
  { id: "temporal", name: "Temporal", kind: "worker", logo: siTemporal, aliases: ["workflow"] },
  { id: "airflow", name: "Airflow", kind: "cron-job", aliases: ["apache airflow"] },
  // Data
  { id: "postgresql", name: "PostgreSQL", kind: "sql-database", logo: siPostgresql, aliases: ["postgres", "pg"] },
  { id: "mysql", name: "MySQL", kind: "sql-database", logo: siMysql },
  { id: "mariadb", name: "MariaDB", kind: "sql-database", logo: siMariadb },
  { id: "sqlite", name: "SQLite", kind: "sql-database", logo: siSqlite },
  { id: "sql-server", name: "SQL Server", kind: "sql-database", aliases: ["mssql", "microsoft"] },
  { id: "cockroachdb", name: "CockroachDB", kind: "sql-database", logo: siCockroachlabs },
  { id: "mongodb", name: "MongoDB", kind: "nosql-database", logo: siMongodb, aliases: ["mongo"] },
  { id: "dynamodb", name: "DynamoDB", kind: "nosql-database", aliases: ["aws", "dynamo"] },
  { id: "cassandra", name: "Cassandra", kind: "nosql-database", aliases: ["apache cassandra"] },
  { id: "firestore", name: "Firestore", kind: "nosql-database", logo: siFirebase, aliases: ["firebase"] },
  { id: "neo4j", name: "Neo4j", kind: "nosql-database", logo: siNeo4j, aliases: ["graph", "graphe"] },
  { id: "redis", name: "Redis", kind: "cache", logo: siRedis, aliases: ["valkey"] },
  { id: "memcached", name: "Memcached", kind: "cache" },
  { id: "elasticsearch", name: "Elasticsearch", kind: "search-index", logo: siElasticsearch, aliases: ["elastic"] },
  { id: "opensearch", name: "OpenSearch", kind: "search-index", logo: siOpensearch },
  { id: "meilisearch", name: "Meilisearch", kind: "search-index", logo: siMeilisearch },
  { id: "s3", name: "S3", kind: "object-storage", aliases: ["aws", "amazon s3"] },
  { id: "gcs", name: "Cloud Storage", kind: "object-storage", logo: siGooglecloudstorage, aliases: ["gcs", "google cloud storage"] },
  { id: "minio", name: "MinIO", kind: "object-storage", logo: siMinio },
  { id: "snowflake", name: "Snowflake", kind: "data-warehouse", logo: siSnowflake },
  { id: "bigquery", name: "BigQuery", kind: "data-warehouse", logo: siGooglebigquery },
  { id: "clickhouse", name: "ClickHouse", kind: "data-warehouse", logo: siClickhouse },
  // Messaging
  { id: "kafka", name: "Kafka", kind: "event-stream", aliases: ["apache kafka"] },
  { id: "pulsar", name: "Pulsar", kind: "event-stream", aliases: ["apache pulsar"] },
  { id: "kinesis", name: "Kinesis", kind: "event-stream", aliases: ["aws"] },
  { id: "rabbitmq", name: "RabbitMQ", kind: "message-queue", logo: siRabbitmq, aliases: ["amqp"] },
  { id: "sqs", name: "SQS", kind: "message-queue", aliases: ["aws", "simple queue service"] },
  { id: "sns", name: "SNS", kind: "pubsub-topic", aliases: ["aws", "simple notification service"] },
  { id: "google-pubsub", name: "Pub/Sub", kind: "pubsub-topic", logo: siGooglepubsub, aliases: ["gcp", "google pubsub"] },
  { id: "nats", name: "NATS", kind: "pubsub-topic", logo: siNatsdotio },
  // Platform
  { id: "auth0", name: "Auth0", kind: "auth-provider", logo: siAuth0 },
  { id: "clerk", name: "Clerk", kind: "auth-provider", logo: siClerk },
  { id: "okta", name: "Okta", kind: "auth-provider", logo: siOkta },
  { id: "keycloak", name: "Keycloak", kind: "auth-provider" },
  { id: "cognito", name: "Cognito", kind: "auth-provider", aliases: ["aws"] },
  { id: "vault", name: "Vault", kind: "secrets-manager", logo: siVault, aliases: ["hashicorp"] },
  { id: "prometheus", name: "Prometheus", kind: "monitoring", logo: siPrometheus },
  { id: "grafana", name: "Grafana", kind: "monitoring", logo: siGrafana },
  { id: "datadog", name: "Datadog", kind: "monitoring", logo: siDatadog },
  { id: "new-relic", name: "New Relic", kind: "monitoring", logo: siNewrelic },
  { id: "sentry", name: "Sentry", kind: "monitoring", logo: siSentry, aliases: ["errors", "erreurs"] },
  { id: "opentelemetry", name: "OpenTelemetry", kind: "monitoring", aliases: ["otel", "tracing"] },
  { id: "splunk", name: "Splunk", kind: "logging", logo: siSplunk },
  { id: "launchdarkly", name: "LaunchDarkly", kind: "feature-flags" },
  // External
  { id: "stripe", name: "Stripe", kind: "payment-provider", logo: siStripe },
  { id: "paypal", name: "PayPal", kind: "payment-provider", logo: siPaypal },
  { id: "adyen", name: "Adyen", kind: "payment-provider", logo: siAdyen },
  { id: "twilio", name: "Twilio", kind: "messaging-provider", aliases: ["sms"] },
  { id: "sendgrid", name: "SendGrid", kind: "messaging-provider", aliases: ["email"] },
  { id: "mailgun", name: "Mailgun", kind: "messaging-provider", logo: siMailgun },
  { id: "resend", name: "Resend", kind: "messaging-provider", logo: siResend },
  { id: "openai", name: "OpenAI", kind: "third-party-api", aliases: ["gpt", "chatgpt", "llm"] },
  { id: "anthropic", name: "Anthropic", kind: "third-party-api", logo: siAnthropic, aliases: ["claude", "llm"] },
  { id: "gemini", name: "Gemini", kind: "third-party-api", logo: siGooglegemini, aliases: ["google", "llm"] },
]

const TECHNOLOGIES_BY_ID = new Map(TECHNOLOGIES.map((tech) => [tech.id, tech]))

/** The catalog entry of a stored `tech` ID; undefined for free text. */
export function technologyOf(tech: string | undefined): TechnologyDefinition | undefined {
  return tech === undefined ? undefined : TECHNOLOGIES_BY_ID.get(tech)
}

/** What a node shows for its `tech`: the product name, or the free text. */
export function technologyName(tech: string): string {
  return technologyOf(tech)?.name ?? tech
}

function normalizeName(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9#+]/g, "")
}

/**
 * The catalog technology a piece of text names, matched on its ID or name
 * ignoring case and punctuation ("Postgres" is not a match, "postgresql",
 * "PostgreSQL" and "Node.js" are). For the AI tools, which write names.
 */
export function findTechnology(text: string): TechnologyDefinition | undefined {
  const wanted = normalizeName(text)
  if (!wanted) return undefined
  return TECHNOLOGIES.find(
    (tech) => normalizeName(tech.id) === wanted || normalizeName(tech.name) === wanted,
  )
}
