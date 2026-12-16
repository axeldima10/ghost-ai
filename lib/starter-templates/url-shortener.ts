import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * URL shortener: a read-heavy system. Reads and writes are split, redirects
 * go through a cache-aside Redis, codes come from reserved ID ranges and
 * clicks are counted asynchronously.
 */
export const urlShortener = defineTemplate(
  {
    id: "url-shortener",
    messageKey: "urlShortener",
    category: "interview",
    level: "beginner",
    tags: ["caching", "databases", "scaling"],
  },
  {
    components: [
      component("browser", "web-app", [0, 1]),
      component("loadBalancer", "load-balancer", [1.5, 1], { tech: "aws-alb" }),
      component("shortenApi", "service", [3, 0], { tech: "nodejs" }),
      component("redirectApi", "service", [3, 2], { tech: "go" }),
      component("idGenerator", "service", [4.5, -1], { detail: true }),
      component("urlCache", "cache", [4.5, 3], { tech: "redis" }),
      component("urlStore", "nosql-database", [6, 1], { tech: "dynamodb" }),
      component("clickEvents", "event-stream", [3, 4.5], { tech: "kafka" }),
      component("analytics", "data-warehouse", [4.5, 4.5], { tech: "clickhouse" }),
    ],
    links: [
      { source: "browser", target: "loadBalancer", label: "sendsRequests", flow: "sync", protocol: "https" },
      { source: "loadBalancer", target: "shortenApi", label: "createsLink", flow: "sync", protocol: "https" },
      { source: "loadBalancer", target: "redirectApi", label: "resolvesCode", flow: "sync", protocol: "https", note: "readRatio" },
      { source: "shortenApi", target: "idGenerator", label: "reservesIds", flow: "sync", protocol: "grpc" },
      { source: "shortenApi", target: "urlStore", label: "savesMapping", flow: "sync", protocol: "https" },
      { source: "redirectApi", target: "urlCache", label: "readsUrl", flow: "sync", protocol: "redis", note: "cacheHits" },
      { source: "redirectApi", target: "urlStore", label: "readsOnMiss", flow: "sync", protocol: "https", note: "onlyOnMiss" },
      { source: "redirectApi", target: "clickEvents", label: "publishesClick", flow: "async", protocol: "kafka" },
      { source: "clickEvents", target: "analytics", label: "loadsClicks", flow: "stream", protocol: "kafka" },
    ],
    zones: [
      { id: "dataSubnet", zoneKind: "subnet-private", members: ["urlCache", "urlStore"], color: "orange" },
      {
        id: "vpc",
        zoneKind: "vpc",
        members: ["loadBalancer", "shortenApi", "redirectApi", "idGenerator", "dataSubnet"],
        color: "teal",
      },
    ],
    notes: [
      note("splitPathsNote", "decision", [0, 2.75]),
      note("idRangesNote", "tradeoff", [7.75, -1]),
    ],
  },
)
