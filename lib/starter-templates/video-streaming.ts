import { component, defineTemplate, note } from "@/lib/starter-templates/build"

/**
 * Video upload and streaming: direct uploads to object storage, a job
 * queue feeding autoscaled transcoding workers, and playback through a CDN.
 */
export const videoStreaming = defineTemplate(
  {
    id: "video-streaming",
    messageKey: "videoStreaming",
    category: "interview",
    level: "advanced",
    tags: ["storage", "queues", "scaling"],
    stack: { cloud: "aws", language: "go", web: "react", mobile: "android", data: "relational" },
  },
  {
    components: [
      component("creatorStudio", "web-app", [0, -1.25], { slot: "web" }),
      component("uploadApi", "service", [1.5, 0], { slot: "service" }),
      component("rawUploads", "object-storage", [3, -1.25], { slot: "objectStore" }),
      component("transcodeJobs", "message-queue", [4.5, 0], { slot: "queue" }),
      component("transcoders", "worker", [6, 0], { detail: true }),
      component("segments", "object-storage", [6, 1.75], { slot: "objectStore" }),
      component("metadataDb", "sql-database", [5.25, 1.75], { slot: "relationalStore" }),
      component("videoApi", "service", [1.5, 2], { slot: "service" }),
      component("viewerApp", "mobile-app", [0, 3.5], { slot: "mobile" }),
      component("cdn", "cdn", [6, 3.5], { slot: "cdn" }),
    ],
    links: [
      { source: "creatorStudio", target: "uploadApi", request: "POST /videos", note: "asksUploadUrl", flow: "sync", protocol: "https" },
      { source: "creatorStudio", target: "rawUploads", request: "PUT /raw/{id}.mp4", note: "presignedNote", flow: "sync", protocol: "https" },
      { source: "uploadApi", target: "metadataDb", request: "INSERT videos", note: "createsVideo", flow: "sync", protocol: "sql" },
      { source: "rawUploads", target: "transcodeJobs", request: "ObjectCreated", note: "queuesJob", flow: "async" },
      { source: "transcodeJobs", target: "transcoders", request: "TranscodeVideo", note: "pullsJob", flow: "async" },
      { source: "transcoders", target: "segments", request: "PUT /{id}/720p/seg_{n}.ts", note: "bitratesNote", flow: "sync", protocol: "https" },
      { source: "transcoders", target: "metadataDb", request: "UPDATE videos", note: "marksReady", flow: "sync", protocol: "sql" },
      { source: "viewerApp", target: "videoApi", request: "GET /videos/{id}", note: "getsManifest", flow: "sync", protocol: "https" },
      { source: "videoApi", target: "metadataDb", request: "SELECT videos", note: "readsMetadata", flow: "sync", protocol: "sql" },
      { source: "viewerApp", target: "cdn", request: "GET /{id}/720p/seg_{n}.ts", note: "adaptiveNote", flow: "stream", protocol: "https" },
      { source: "cdn", target: "segments", request: "GET /{id}/720p/seg_{n}.ts", note: "onlyOnMiss", flow: "sync", protocol: "https" },
    ],
    zones: [
      { id: "workerFleet", zoneKind: "cluster", members: ["transcoders"], color: "blue" },
      {
        id: "region",
        zoneKind: "region",
        members: ["uploadApi", "rawUploads", "transcodeJobs", "workerFleet", "segments", "metadataDb", "videoApi"],
        color: "teal",
      },
    ],
    notes: [
      note("directUploadNote", "decision", [3, -3.5]),
      note("transcodeOnceNote", "tradeoff", [8, 0]),
      note("assumptionsNote", "info", [8, 2.5]),
    ],
  },
)
