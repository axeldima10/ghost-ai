import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * Rate limiter: a token bucket per API key in Redis, checked by the API
 * gateway before any service sees the call.
 */
export const rateLimiter = defineTemplate(
  {
    id: "rate-limiter",
    messageKey: "rateLimiter",
    category: "infrastructure",
    level: "intermediate",
    tags: ["caching", "security", "scaling"],
    stack: { cloud: "agnostic", language: "go", web: "react", mobile: "ios", data: "key-value" },
  },
  {
    components: [
      component("apiClients", "web-app", [0, 1], { detail: true }),
      component("loadBalancer", "load-balancer", [1.5, 1], { slot: "loadBalancer" }),
      component("gateway", "api-gateway", [3, 1], { slot: "apiGateway" }),
      component("tokenBuckets", "cache", [3, -0.75], { slot: "cache" }),
      component("limitRules", "service", [5, -0.75], { slot: "service", detail: true }),
      component("metrics", "monitoring", [3, 2.75], { slot: "monitoring" }),
      component("ordersService", "service", [5.25, 0.5], { slot: "service" }),
      component("usersService", "service", [5.25, 1.75], { slot: "service" }),
    ],
    links: [
      { source: "apiClients", target: "loadBalancer", request: "GET /v1/* · POST /v1/*", note: "tooManyNote", flow: "sync", protocol: "https", arrowheads: { start: "arrow", end: "arrow" } },
      { source: "loadBalancer", target: "gateway", request: "GET /v1/* · POST /v1/*", note: "anyGateway", flow: "sync", protocol: "https" },
      { source: "gateway", target: "tokenBuckets", request: "EVAL take_token", note: "atomicNote", flow: "sync", protocol: "redis" },
      { source: "gateway", target: "limitRules", request: "GET /limits/{key}", note: "cachedNote", flow: "sync", protocol: "https" },
      { source: "gateway", target: "ordersService", request: "ListOrders · CreateOrder", note: "forwardsAllowed", flow: "sync", protocol: "grpc" },
      { source: "gateway", target: "usersService", request: "GetUser · UpdateUser", note: "forwardsAllowed", flow: "sync", protocol: "grpc" },
      { source: "metrics", target: "gateway", request: "GET /metrics", note: "scrapesRejections", flow: "dependency", protocol: "https" },
    ],
    zones: [
      { id: "edgeTier", zoneKind: "tier", members: ["loadBalancer", "gateway"], color: "purple" },
      {
        id: "vpc",
        zoneKind: "vpc",
        members: ["edgeTier", "tokenBuckets", "limitRules", "metrics", "ordersService", "usersService"],
        color: "teal",
      },
    ],
    notes: [
      note("tokenBucketNote", "decision", [0, 2.5]),
      note("failOpenNote", "tradeoff", [3, 4]),
      note("placementNote", "info", [7.25, -1]),
    ],
  },
)
