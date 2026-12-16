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
  },
  {
    components: [
      component("storefront", "web-app", [0, 1], { tech: "nextjs" }),
      component("identity", "auth-provider", [1.5, -1.75], { tech: "clerk" }),
      component("gateway", "api-gateway", [1.5, 1], { tech: "kong" }),
      component("orderService", "service", [3, 1], { tech: "spring-boot" }),
      component("orderDb", "sql-database", [3, 2.75], { tech: "postgresql" }),
      component("sagaCommands", "message-queue", [4.5, 0], { tech: "rabbitmq" }),
      component("orderEvents", "event-stream", [7.5, 1], { tech: "kafka" }),
      component("paymentService", "service", [6, 0], { tech: "go" }),
      component("inventoryService", "service", [6, 2], { tech: "java" }),
      component("inventoryDb", "sql-database", [6, 3.5], { tech: "postgresql" }),
      component("stripe", "payment-provider", [9, 0], { tech: "stripe" }),
    ],
    links: [
      { source: "storefront", target: "gateway", label: "placesOrder", flow: "sync", protocol: "https" },
      { source: "gateway", target: "identity", label: "verifiesSession", flow: "sync", protocol: "https" },
      { source: "gateway", target: "orderService", label: "createsOrder", flow: "sync", protocol: "grpc", note: "idempotencyNote" },
      { source: "orderService", target: "orderDb", label: "savesPending", flow: "sync", protocol: "sql" },
      { source: "orderService", target: "sagaCommands", label: "sendsSagaSteps", flow: "async", protocol: "amqp" },
      { source: "sagaCommands", target: "paymentService", label: "chargeCard", flow: "async", protocol: "amqp" },
      { source: "sagaCommands", target: "inventoryService", label: "reserveStock", flow: "async", protocol: "amqp" },
      { source: "paymentService", target: "stripe", label: "createsPayment", flow: "sync", protocol: "https", note: "stripeLatency" },
      { source: "inventoryService", target: "inventoryDb", label: "holdsStock", flow: "sync", protocol: "sql" },
      { source: "paymentService", target: "orderEvents", label: "publishesPaid", flow: "stream", protocol: "kafka" },
      { source: "inventoryService", target: "orderEvents", label: "publishesReserved", flow: "stream", protocol: "kafka" },
      { source: "orderEvents", target: "orderService", label: "advancesSaga", flow: "stream", protocol: "kafka" },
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
