import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * Event-driven microservices: an order service publishes events through a
 * transactional outbox to Kafka; independent consumers react, and events
 * that keep failing land in a dead-letter queue.
 */
export const eventDriven = defineTemplate(
  {
    id: "event-driven",
    messageKey: "eventDriven",
    category: "infrastructure",
    level: "intermediate",
    tags: ["queues", "microservices", "consistency"],
  },
  {
    components: [
      component("webApp", "web-app", [0, 1], { tech: "nextjs" }),
      component("gateway", "api-gateway", [1.5, 1], { tech: "aws-api-gateway" }),
      component("orderService", "service", [3, 1], { tech: "nodejs" }),
      component("orderDb", "sql-database", [3, 2.6], { tech: "postgresql" }),
      component("orderEvents", "event-stream", [4.5, 1], { tech: "kafka" }),
      component("billing", "service", [6, -0.5], { tech: "java" }),
      component("shipping", "service", [6, 1], { tech: "go" }),
      component("emails", "worker", [6, 2.5], { tech: "nodejs" }),
      component("shippingDb", "nosql-database", [7.5, 1], { tech: "mongodb" }),
      component("emailProvider", "messaging-provider", [9, 2.5], { tech: "sendgrid" }),
      component("deadLetters", "message-queue", [4.5, 3.75], { tech: "sqs" }),
    ],
    links: [
      { source: "webApp", target: "gateway", label: "placesOrder", flow: "sync", protocol: "https" },
      { source: "gateway", target: "orderService", label: "createsOrder", flow: "sync", protocol: "grpc" },
      { source: "orderService", target: "orderDb", label: "writesWithOutbox", flow: "sync", protocol: "sql", note: "oneTransaction" },
      { source: "orderService", target: "orderEvents", label: "publishesPlaced", flow: "stream", protocol: "kafka" },
      { source: "orderEvents", target: "billing", label: "deliversEvent", flow: "stream", protocol: "kafka" },
      { source: "orderEvents", target: "shipping", label: "deliversEvent", flow: "stream", protocol: "kafka" },
      { source: "orderEvents", target: "emails", label: "deliversEvent", flow: "stream", protocol: "kafka" },
      { source: "shipping", target: "shippingDb", label: "createsShipment", flow: "sync", protocol: "MongoDB" },
      { source: "emails", target: "emailProvider", label: "sendsReceipt", flow: "async", protocol: "https" },
      { source: "emails", target: "deadLetters", label: "parksFailures", flow: "async", protocol: "https", note: "afterRetries" },
    ],
    zones: [
      { id: "ordering", zoneKind: "group", members: ["orderService", "orderDb"], color: "blue" },
      { id: "consumers", zoneKind: "group", members: ["billing", "shipping", "emails", "shippingDb"], color: "purple" },
    ],
    notes: [
      note("outboxNote", "decision", [0, 2.5]),
      note("eventualNote", "tradeoff", [9, -0.75]),
      note("deadLetterNote", "risk", [7.25, 3.25]),
    ],
  },
)
