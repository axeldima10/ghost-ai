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
  },
  {
    components: [
      component("apiClients", "web-app", [0, 1], { detail: true }),
      component("loadBalancer", "load-balancer", [1.5, 1], { tech: "haproxy" }),
      component("gateway", "api-gateway", [3, 1], { tech: "kong" }),
      component("tokenBuckets", "cache", [3, -0.75], { tech: "redis" }),
      component("limitRules", "service", [1.5, -0.75], { detail: true }),
      component("metrics", "monitoring", [4.5, -0.75], { tech: "prometheus" }),
      component("ordersService", "service", [4.75, 0.5], { tech: "go" }),
      component("usersService", "service", [4.75, 1.75], { tech: "go" }),
    ],
    links: [
      { source: "apiClients", target: "loadBalancer", label: "callsApi", flow: "sync", protocol: "https", note: "tooManyNote", arrowheads: { start: "arrow", end: "arrow" } },
      { source: "loadBalancer", target: "gateway", label: "forwards", flow: "sync", protocol: "https" },
      { source: "gateway", target: "tokenBuckets", label: "takesToken", flow: "sync", protocol: "redis", note: "atomicNote" },
      { source: "gateway", target: "limitRules", label: "loadsLimits", flow: "sync", protocol: "https", note: "cachedNote" },
      { source: "gateway", target: "ordersService", label: "forwardsAllowed", flow: "sync", protocol: "grpc" },
      { source: "gateway", target: "usersService", label: "forwardsAllowed", flow: "sync", protocol: "grpc" },
      { source: "metrics", target: "gateway", label: "scrapesRejections", flow: "dependency", protocol: "https" },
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
      note("failOpenNote", "tradeoff", [3, 2.75]),
      note("placementNote", "info", [6.75, -1]),
    ],
  },
)
