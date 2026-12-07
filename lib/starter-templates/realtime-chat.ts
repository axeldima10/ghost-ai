import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * Real-time chat: stateless WebSocket gateways behind a layer-4 load
 * balancer, presence with heartbeats in Redis, an append-only message store
 * and fan-out to room members through an event stream.
 */
export const realtimeChat = defineTemplate(
  {
    id: "realtime-chat",
    messageKey: "realtimeChat",
    category: "interview",
    level: "intermediate",
    tags: ["real-time", "databases", "queues", "scaling"],
  },
  {
    components: [
      component("mobileApp", "mobile-app", [0, 0.5], { tech: "ios" }),
      component("webApp", "web-app", [0, 2], { tech: "react" }),
      component("loadBalancer", "load-balancer", [1.5, 1.25], { detail: true }),
      component("gateway", "service", [3, 1.25], { tech: "go" }),
      component("presence", "service", [4.5, -0.25], { detail: true }),
      component("presenceStore", "cache", [6, -0.25], { tech: "redis" }),
      component("messageService", "service", [4.5, 1.25], { tech: "nodejs" }),
      component("messageStore", "nosql-database", [6, 1.25], { tech: "cassandra" }),
      component("roomEvents", "event-stream", [4.5, 2.75], { tech: "kafka" }),
      component("pushWorker", "worker", [6, 2.75], { detail: true }),
      component("pushProvider", "messaging-provider", [7.5, 2.75], { detail: true }),
    ],
    links: [
      { source: "mobileApp", target: "loadBalancer", label: "opensConnection", flow: "stream", protocol: "websocket" },
      { source: "webApp", target: "loadBalancer", label: "opensConnection", flow: "stream", protocol: "websocket" },
      { source: "loadBalancer", target: "gateway", label: "keepsSession", flow: "stream", protocol: "websocket", note: "stickyNote" },
      { source: "gateway", target: "presence", label: "sendsHeartbeats", flow: "sync", protocol: "grpc", note: "heartbeatNote" },
      { source: "presence", target: "presenceStore", label: "updatesStatus", flow: "sync", protocol: "redis", note: "ttlNote" },
      { source: "gateway", target: "messageService", label: "sendsMessage", flow: "sync", protocol: "grpc" },
      { source: "messageService", target: "messageStore", label: "storesMessage", flow: "sync", protocol: "CQL" },
      { source: "messageService", target: "roomEvents", label: "publishesToRoom", flow: "stream", protocol: "kafka" },
      { source: "roomEvents", target: "gateway", label: "deliversToMembers", flow: "stream", protocol: "kafka" },
      { source: "roomEvents", target: "pushWorker", label: "offlineMembers", flow: "async", protocol: "kafka" },
      { source: "pushWorker", target: "pushProvider", label: "sendsNotification", flow: "async", protocol: "https" },
    ],
    zones: [
      { id: "dataSubnet", zoneKind: "subnet-private", members: ["presenceStore", "messageStore"], color: "orange" },
      {
        id: "region",
        zoneKind: "region",
        members: ["loadBalancer", "gateway", "presence", "messageService", "roomEvents", "pushWorker", "dataSubnet"],
        color: "blue",
      },
    ],
    notes: [
      note("statelessNote", "decision", [0, 3.5]),
      note("cassandraNote", "tradeoff", [3, 4.25]),
      note("reconnectNote", "risk", [6, 4.25]),
    ],
  },
)
