import type { EdgeFlow } from "@/types/canvas"

/**
 * Protocol presets for connections (spec 38). An edge stores the preset ID,
 * or free text for anything else. Protocol names are technical terms, the
 * same in every language, so they are not translated. A preset may carry the
 * flow it usually means (Kafka → stream, AMQP → async, SQL → sync), applied
 * when the protocol is picked and the edge has no flow yet.
 */
export interface EdgeProtocolPreset {
  id: string
  /** Display name, shown in Geist Mono on the edge label. */
  name: string
  defaultFlow?: EdgeFlow
  /** Other spellings that find the preset ("redis protocol", "resp"). */
  aliases?: readonly string[]
}

export const EDGE_PROTOCOLS: readonly EdgeProtocolPreset[] = [
  { id: "https", name: "HTTPS", defaultFlow: "sync" },
  { id: "http2", name: "HTTP/2", defaultFlow: "sync", aliases: ["h2"] },
  { id: "rest", name: "REST", defaultFlow: "sync" },
  { id: "graphql", name: "GraphQL", defaultFlow: "sync" },
  { id: "grpc", name: "gRPC", defaultFlow: "sync" },
  { id: "websocket", name: "WebSocket", defaultFlow: "stream", aliases: ["ws", "wss"] },
  { id: "sse", name: "SSE", defaultFlow: "stream", aliases: ["server-sent events"] },
  { id: "tcp", name: "TCP" },
  { id: "udp", name: "UDP" },
  { id: "sql", name: "SQL", defaultFlow: "sync" },
  { id: "redis", name: "Redis", defaultFlow: "sync", aliases: ["redis protocol", "resp"] },
  { id: "amqp", name: "AMQP", defaultFlow: "async", aliases: ["rabbitmq"] },
  { id: "kafka", name: "Kafka", defaultFlow: "stream" },
  { id: "mqtt", name: "MQTT", defaultFlow: "async" },
  { id: "smtp", name: "SMTP", defaultFlow: "async", aliases: ["email"] },
  { id: "s3", name: "S3 API", defaultFlow: "sync" },
  { id: "webhook", name: "Webhook", defaultFlow: "async" },
  { id: "mtls", name: "mTLS" },
]

const BY_ID = new Map(EDGE_PROTOCOLS.map((preset) => [preset.id, preset]))

/** Lowercase, without spaces or punctuation: "HTTP/2" → "http2". */
function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "")
}

const BY_SPELLING = new Map<string, EdgeProtocolPreset>()
for (const preset of EDGE_PROTOCOLS) {
  for (const spelling of [preset.id, preset.name, ...(preset.aliases ?? [])]) {
    const key = normalize(spelling)
    if (!BY_SPELLING.has(key)) BY_SPELLING.set(key, preset)
  }
}

/** The preset with this ID, if any. */
export function edgeProtocolOf(id: string): EdgeProtocolPreset | undefined {
  return BY_ID.get(id)
}

/** The preset an ID, name or alias refers to, ignoring case and punctuation. */
export function findEdgeProtocol(text: string): EdgeProtocolPreset | undefined {
  const key = normalize(text)
  return key ? BY_SPELLING.get(key) : undefined
}

/** How a stored protocol is shown: the preset name, else the text itself. */
export function edgeProtocolName(protocol: string): string {
  return edgeProtocolOf(protocol)?.name ?? protocol
}

/** A protocol as stored: the preset ID when the text names one, else the text. */
export function storedEdgeProtocol(text: string): string {
  return findEdgeProtocol(text)?.id ?? text
}
