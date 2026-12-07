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
  },
  {
    components: [
      component("mobileApp", "mobile-app", [0, 1], { tech: "android" }),
      component("gateway", "api-gateway", [1.5, 1], { tech: "aws-api-gateway" }),
      component("postService", "service", [3, 0], { tech: "go" }),
      component("postStore", "nosql-database", [3, -1.5], { tech: "cassandra" }),
      component("newPosts", "event-stream", [4.5, 0], { tech: "kafka" }),
      component("fanoutWorkers", "worker", [6, 0], { detail: true }),
      component("socialGraph", "sql-database", [7.5, 0], { tech: "mysql" }),
      component("feedService", "service", [3, 2.25], { tech: "go" }),
      component("timelineCache", "cache", [6, 2.25], { tech: "redis" }),
      component("postCache", "cache", [4.5, 3.5], { tech: "memcached" }),
    ],
    links: [
      { source: "mobileApp", target: "gateway", label: "postsAndReads", flow: "sync", protocol: "https" },
      { source: "gateway", target: "postService", label: "createsPost", flow: "sync", protocol: "grpc" },
      { source: "gateway", target: "feedService", label: "getsFeed", flow: "sync", protocol: "grpc" },
      { source: "postService", target: "postStore", label: "savesPost", flow: "sync", protocol: "CQL" },
      { source: "postService", target: "newPosts", label: "publishesPost", flow: "stream", protocol: "kafka" },
      { source: "newPosts", target: "fanoutWorkers", label: "consumesPosts", flow: "stream", protocol: "kafka" },
      { source: "fanoutWorkers", target: "socialGraph", label: "readsFollowers", flow: "sync", protocol: "sql" },
      { source: "fanoutWorkers", target: "timelineCache", label: "pushesToTimelines", flow: "async", protocol: "redis", note: "skipsCelebrities" },
      { source: "feedService", target: "timelineCache", label: "readsTimeline", flow: "sync", protocol: "redis", note: "timelineLatency" },
      { source: "feedService", target: "postCache", label: "loadsPosts", flow: "sync", protocol: "Memcached" },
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
