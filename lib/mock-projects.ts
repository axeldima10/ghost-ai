import type { ProjectSummary } from "@/types/project"

/** Placeholder projects until the projects API exists. */
export const MOCK_PROJECTS: ProjectSummary[] = [
  {
    id: "mock-1",
    name: "Payments Platform",
    slug: "payments-platform",
    isOwner: true,
  },
  {
    id: "mock-2",
    name: "Event Ingestion Pipeline",
    slug: "event-ingestion-pipeline",
    isOwner: true,
  },
  {
    id: "mock-3",
    name: "Search Service",
    slug: "search-service",
    isOwner: false,
  },
]
