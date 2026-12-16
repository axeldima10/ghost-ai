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
  },
  {
    components: [
      component("creatorStudio", "web-app", [0, -1.25], { tech: "react" }),
      component("uploadApi", "service", [1.5, 0], { tech: "nodejs" }),
      component("rawUploads", "object-storage", [3, -1.25], { tech: "s3" }),
      component("transcodeJobs", "message-queue", [4.5, 0], { tech: "sqs" }),
      component("transcoders", "worker", [6, 0], { detail: true }),
      component("segments", "object-storage", [6, 1.75], { tech: "s3" }),
      component("metadataDb", "sql-database", [5.25, 1.75], { tech: "postgresql" }),
      component("videoApi", "service", [1.5, 2], { tech: "nodejs" }),
      component("viewerApp", "mobile-app", [0, 3.5], { tech: "android" }),
      component("cdn", "cdn", [6, 3.5], { tech: "cloudfront" }),
    ],
    links: [
      { source: "creatorStudio", target: "uploadApi", label: "asksUploadUrl", flow: "sync", protocol: "https" },
      { source: "creatorStudio", target: "rawUploads", label: "uploadsFile", flow: "sync", protocol: "s3", note: "presignedNote" },
      { source: "uploadApi", target: "metadataDb", label: "createsVideo", flow: "sync", protocol: "sql" },
      { source: "rawUploads", target: "transcodeJobs", label: "queuesJob", flow: "async", protocol: "S3 event" },
      { source: "transcodeJobs", target: "transcoders", label: "pullsJob", flow: "async", protocol: "https" },
      { source: "transcoders", target: "segments", label: "writesSegments", flow: "sync", protocol: "s3", note: "bitratesNote" },
      { source: "transcoders", target: "metadataDb", label: "marksReady", flow: "sync", protocol: "sql" },
      { source: "viewerApp", target: "videoApi", label: "getsManifest", flow: "sync", protocol: "https" },
      { source: "videoApi", target: "metadataDb", label: "readsMetadata", flow: "sync", protocol: "sql" },
      { source: "viewerApp", target: "cdn", label: "streamsSegments", flow: "stream", protocol: "https", note: "adaptiveNote" },
      { source: "cdn", target: "segments", label: "fetchesOnMiss", flow: "sync", protocol: "s3", note: "onlyOnMiss" },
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
