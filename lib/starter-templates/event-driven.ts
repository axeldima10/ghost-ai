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
    stack: { cloud: "aws", language: "nodejs", web: "nextjs", mobile: "ios", data: "key-value" },
  },
  {
    components: [
      component("webApp", "web-app", [0, 1], { slot: "web" }),
      component("gateway", "api-gateway", [1.5, 1], { slot: "apiGateway" }),
      component("orderService", "service", [3, 1], { slot: "service" }),
      component("orderDb", "sql-database", [3, 2.6], { slot: "relationalStore" }),
      component("orderEvents", "event-stream", [4.5, 1], { tech: "kafka", detail: true }),
      component("billing", "service", [6, -0.5], { slot: "service" }),
      component("shipping", "service", [6, 1], { slot: "service" }),
      component("emails", "worker", [6, 2.5], { slot: "service" }),
      component("shippingDb", "nosql-database", [7.5, 1], { slot: "mainStore" }),
      component("emailProvider", "messaging-provider", [9, 2.5], { tech: "sendgrid" }),
      component("deadLetters", "message-queue", [4.5, 3.75], { slot: "queue" }),
    ],
    links: [
      { source: "webApp", target: "gateway", request: "POST /orders", note: "placesOrder", flow: "sync", protocol: "https" },
      { source: "gateway", target: "orderService", request: "CreateOrder", note: "handsOver", flow: "sync", protocol: "grpc" },
      { source: "orderService", target: "orderDb", request: "INSERT orders · INSERT outbox", note: "oneTransaction", flow: "sync", protocol: "sql" },
      { source: "orderService", target: "orderEvents", request: "OrderPlaced", note: "relaysEvent", flow: "stream" },
      { source: "orderEvents", target: "billing", request: "OrderPlaced", note: "issuesInvoice", flow: "stream" },
      { source: "orderEvents", target: "shipping", request: "OrderPlaced", note: "preparesParcel", flow: "stream" },
      { source: "orderEvents", target: "emails", request: "OrderPlaced", note: "writesReceipt", flow: "stream" },
      {
        source: "shipping",
        target: "shippingDb",
        request: { sql: "INSERT shipments", dynamodb: "PutItem shipments", document: "SET shipments/{id}", "wide-column": "INSERT shipments" },
        note: "createsShipment", flow: "sync",
      },
      { source: "emails", target: "emailProvider", request: "POST /v3/mail/send", note: "sendsReceipt", flow: "async", protocol: "https" },
      { source: "emails", target: "deadLetters", request: "OrderPlaced", note: "afterRetries", flow: "async" },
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
