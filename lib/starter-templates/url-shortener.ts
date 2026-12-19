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
    stack: { cloud: "aws", language: "go", web: "react", mobile: "ios", data: "key-value" },
  },
  {
    components: [
      component("browser", "web-app", [0, 1], { slot: "web" }),
      component("loadBalancer", "load-balancer", [1.5, 1], { slot: "loadBalancer" }),
      component("shortenApi", "service", [3, 0], { slot: "service" }),
      component("redirectApi", "service", [3, 2], { slot: "service" }),
      component("idGenerator", "service", [4.5, -1], { slot: "service", detail: true }),
      component("urlCache", "cache", [4.5, 3], { slot: "cache" }),
      component("urlStore", "nosql-database", [6, 1], { slot: "mainStore" }),
      component("clickEvents", "event-stream", [3, 4.5], { slot: "stream" }),
      component("analytics", "data-warehouse", [4.5, 4.5], { slot: "warehouse" }),
    ],
    links: [
      { source: "browser", target: "loadBalancer", request: "POST /api/links · GET /{code}", note: "usesLinks", flow: "sync", protocol: "https" },
      { source: "loadBalancer", target: "shortenApi", request: "POST /api/links", note: "createsLink", flow: "sync", protocol: "https" },
      { source: "loadBalancer", target: "redirectApi", request: "GET /{code}", note: "opensLink", flow: "sync", protocol: "https" },
      { source: "shortenApi", target: "idGenerator", request: "ReserveRange", note: "reservesIds", flow: "sync", protocol: "grpc" },
      {
        source: "shortenApi",
        target: "urlStore",
        request: { sql: "INSERT links", dynamodb: "PutItem links", document: "SET links/{code}", "wide-column": "INSERT links" },
        note: "savesMapping", flow: "sync",
      },
      { source: "redirectApi", target: "urlCache", request: "GET url:{code}", note: "cacheHits", flow: "sync", protocol: "redis" },
      {
        source: "redirectApi",
        target: "urlStore",
        request: { sql: "SELECT links", dynamodb: "GetItem links", document: "GET links/{code}", "wide-column": "SELECT links" },
        note: "onlyOnMiss", flow: "sync",
      },
      { source: "redirectApi", target: "clickEvents", request: "ClickRecorded", note: "recordsClick", flow: "async" },
      { source: "clickEvents", target: "analytics", request: "INSERT clicks", note: "loadsClicks", flow: "stream" },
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
