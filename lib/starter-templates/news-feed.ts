import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * News feed: posts fan out on write into per-user timeline caches, feeds
 * are one cache read, and celebrities' posts are merged in at read time.
 */
export const newsFeed = defineTemplate(
  {
    id: "news-feed",
    messageKey: "newsFeed",
    category: "interview",
    level: "advanced",
    tags: ["caching", "queues", "scaling"],
    stack: { cloud: "aws", language: "go", web: "react", mobile: "android", data: "key-value" },
  },
  {
    components: [
      component("mobileApp", "mobile-app", [0, 1], { slot: "mobile" }),
      component("gateway", "api-gateway", [1.5, 1], { slot: "apiGateway" }),
      component("postService", "service", [3, 0], { slot: "service" }),
      component("postStore", "nosql-database", [3, -1.5], { slot: "keyValueStore" }),
      component("newPosts", "event-stream", [4.5, 0], { slot: "stream" }),
      component("fanoutWorkers", "worker", [6, 0], { slot: "service", detail: true }),
      component("socialGraph", "sql-database", [7.5, 0], { slot: "relationalStore" }),
      component("feedService", "service", [3, 2.25], { slot: "service" }),
      component("timelineCache", "cache", [6, 2.25], { slot: "cache" }),
      component("postCache", "cache", [4.5, 3.5], { slot: "cache" }),
    ],
    links: [
      { source: "mobileApp", target: "gateway", request: "POST /posts · GET /feed", note: "postsAndReads", flow: "sync", protocol: "https" },
      { source: "gateway", target: "postService", request: "CreatePost", note: "createsPost", flow: "sync", protocol: "grpc" },
      { source: "gateway", target: "feedService", request: "GetFeed", note: "getsFeed", flow: "sync", protocol: "grpc" },
      {
        source: "postService",
        target: "postStore",
        request: { sql: "INSERT posts", dynamodb: "PutItem posts", document: "SET posts/{id}", "wide-column": "INSERT posts" },
        note: "savesPost", flow: "sync",
      },
      { source: "postService", target: "newPosts", request: "PostCreated", note: "announcesPost", flow: "stream" },
      { source: "newPosts", target: "fanoutWorkers", request: "PostCreated", note: "inBackground", flow: "stream" },
      { source: "fanoutWorkers", target: "socialGraph", request: "SELECT follows", note: "readsFollowers", flow: "sync", protocol: "sql" },
      { source: "fanoutWorkers", target: "timelineCache", request: "LPUSH timeline:{user}", note: "skipsCelebrities", flow: "async", protocol: "redis" },
      { source: "feedService", target: "timelineCache", request: "LRANGE timeline:{user}", note: "timelineLatency", flow: "sync", protocol: "redis" },
      { source: "feedService", target: "postCache", request: "MGET post:{id}", note: "loadsPosts", flow: "sync", protocol: "redis" },
    ],
    zones: [
      {
        id: "writePath",
        zoneKind: "tier",
        members: ["postService", "postStore", "newPosts", "fanoutWorkers", "socialGraph"],
        color: "purple",
      },
      {
        id: "readPath",
        zoneKind: "tier",
        members: ["feedService", "timelineCache", "postCache"],
        color: "blue",
      },
    ],
    notes: [
      note("fanoutNote", "decision", [0, 2.25]),
      note("celebrityNote", "tradeoff", [7.5, 2.25]),
      note("timelineSizeNote", "info", [0, -2]),
    ],
  },
)
