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
    stack: { cloud: "agnostic", language: "go", web: "react", mobile: "ios", data: "key-value" },
  },
  {
    components: [
      component("mobileApp", "mobile-app", [0, 0.5], { slot: "mobile" }),
      component("webApp", "web-app", [0, 2], { slot: "web" }),
      component("loadBalancer", "load-balancer", [1.5, 1.25], { slot: "loadBalancer", detail: true }),
      component("gateway", "service", [3, 1.25], { slot: "service" }),
      component("presence", "service", [5, -0.25], { slot: "service", detail: true }),
      component("presenceStore", "cache", [6.5, -0.25], { slot: "cache" }),
      component("messageService", "service", [5, 1.25], { slot: "service" }),
      component("messageStore", "nosql-database", [6.5, 1.25], { slot: "keyValueStore" }),
      component("roomEvents", "event-stream", [5, 2.75], { tech: "kafka", detail: true }),
      component("pushWorker", "worker", [6.5, 2.75], { slot: "service", detail: true }),
      component("pushProvider", "messaging-provider", [8, 2.75], { detail: true }),
    ],
    links: [
      { source: "mobileApp", target: "loadBalancer", request: "GET /ws", note: "opensConnection", flow: "stream", protocol: "websocket" },
      { source: "webApp", target: "loadBalancer", request: "GET /ws", note: "opensConnection", flow: "stream", protocol: "websocket" },
      { source: "loadBalancer", target: "gateway", request: "message.send · message.new", note: "stickyNote", flow: "stream", protocol: "websocket" },
      { source: "gateway", target: "presence", request: "SendHeartbeat", note: "heartbeatNote", flow: "sync", protocol: "grpc" },
      { source: "presence", target: "presenceStore", request: "SET online:{user} EX 30", note: "ttlNote", flow: "sync", protocol: "redis" },
      { source: "gateway", target: "messageService", request: "SendMessage", note: "handsOver", flow: "sync", protocol: "grpc" },
      {
        source: "messageService",
        target: "messageStore",
        request: { sql: "INSERT messages", dynamodb: "PutItem messages", document: "ADD messages", "wide-column": "INSERT messages" },
        note: "storesMessage", flow: "sync",
      },
      { source: "messageService", target: "roomEvents", request: "MessageSent", note: "publishesToRoom", flow: "stream" },
      { source: "roomEvents", target: "gateway", request: "MessageSent", note: "deliversToMembers", flow: "stream" },
      { source: "roomEvents", target: "pushWorker", request: "MessageSent", note: "offlineMembers", flow: "async" },
      { source: "pushWorker", target: "pushProvider", request: "POST /3/device/{token}", note: "sendsNotification", flow: "async", protocol: "https" },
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
