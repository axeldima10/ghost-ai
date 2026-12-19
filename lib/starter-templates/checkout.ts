import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * E-commerce checkout: an API gateway in front of order, payment and
 * inventory services, coordinated by a saga over a command queue and an
 * event stream, with Stripe as the payment provider.
 */
export const checkout = defineTemplate(
  {
    id: "checkout",
    messageKey: "checkout",
    category: "interview",
    level: "advanced",
    tags: ["payments", "queues", "consistency", "microservices"],
    stack: { cloud: "aws", language: "spring-boot", web: "nextjs", mobile: "ios", data: "relational" },
  },
  {
    components: [
      component("storefront", "web-app", [0, 1], { slot: "web" }),
      component("identity", "auth-provider", [1.5, -1.75], { slot: "auth" }),
      component("gateway", "api-gateway", [1.5, 1], { slot: "apiGateway" }),
      component("orderService", "service", [3, 1], { slot: "service" }),
      component("orderDb", "sql-database", [3, 2.75], { slot: "relationalStore" }),
      component("sagaCommands", "message-queue", [4.5, 0], { slot: "queue" }),
      component("orderEvents", "event-stream", [7.5, 1], { slot: "stream" }),
      component("paymentService", "service", [6, 0], { slot: "service" }),
      component("inventoryService", "service", [6, 2], { slot: "service" }),
      component("inventoryDb", "sql-database", [6, 3.5], { slot: "relationalStore" }),
      component("stripe", "payment-provider", [9, 0], { tech: "stripe", detail: true }),
    ],
    links: [
      { source: "storefront", target: "gateway", request: "POST /orders", note: "placesOrder", flow: "sync", protocol: "https" },
      { source: "gateway", target: "identity", request: "POST /sessions/verify", note: "verifiesSession", flow: "sync", protocol: "https" },
      { source: "gateway", target: "orderService", request: "CreateOrder", note: "idempotencyNote", flow: "sync", protocol: "grpc" },
      { source: "orderService", target: "orderDb", request: "INSERT orders", note: "savesPending", flow: "sync", protocol: "sql" },
      { source: "orderService", target: "sagaCommands", request: "ReserveStock · ChargeCard", note: "queuesSteps", flow: "async" },
      { source: "sagaCommands", target: "paymentService", request: "ChargeCard", note: "asksCharge", flow: "async" },
      { source: "sagaCommands", target: "inventoryService", request: "ReserveStock", note: "asksHold", flow: "async" },
      { source: "paymentService", target: "stripe", request: "POST /v1/payment_intents", note: "chargesCard", flow: "sync", protocol: "https" },
      { source: "inventoryService", target: "inventoryDb", request: "UPDATE stock", note: "holdsStock", flow: "sync", protocol: "sql" },
      { source: "paymentService", target: "orderEvents", request: "PaymentSucceeded", note: "announcesPaid", flow: "stream" },
      { source: "inventoryService", target: "orderEvents", request: "StockReserved", note: "announcesReserved", flow: "stream" },
      { source: "orderEvents", target: "orderService", request: "PaymentSucceeded", note: "confirmsOrder", flow: "stream" },
    ],
    zones: [
      {
        id: "vpc",
        zoneKind: "vpc",
        members: [
          "gateway",
          "orderService",
          "orderDb",
          "sagaCommands",
          "orderEvents",
          "paymentService",
          "inventoryService",
          "inventoryDb",
        ],
        color: "teal",
      },
    ],
    notes: [
      note("sagaNote", "decision", [0, 2.5]),
      note("idempotencyRiskNote", "risk", [9, 2.5]),
      note("pendingNote", "tradeoff", [9, 1]),
    ],
  },
)
