import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * Monolith to start: one web app serving pages and the API, one database,
 * and a note on when splitting into services starts to pay off.
 */
export const monolith = defineTemplate(
  {
    id: "monolith",
    messageKey: "monolith",
    category: "starting-point",
    level: "beginner",
    tags: ["databases", "scaling"],
    stack: { cloud: "agnostic", language: "nodejs", web: "react", mobile: "ios", data: "relational" },
  },
  {
    components: [
      component("browser", "web-app", [0, 1], { slot: "web" }),
      component("app", "service", [2, 1], { slot: "service", detail: true }),
      component("database", "sql-database", [4, 1], { slot: "relationalStore" }),
    ],
    links: [
      { source: "browser", target: "app", request: "GET /* · POST /api/*", note: "loadsPages", flow: "sync", protocol: "https" },
      { source: "app", target: "database", request: "SELECT tasks · UPDATE tasks", note: "pooledNote", flow: "sync", protocol: "sql" },
    ],
    zones: [{ id: "region", zoneKind: "region", members: ["app", "database"], color: "blue" }],
    notes: [
      note("startSimpleNote", "decision", [1, 2.25]),
      note("whenToSplitNote", "info", [3.25, 2.25]),
    ],
  },
)
