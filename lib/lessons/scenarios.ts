import type { TemplateScenarios } from "@/lib/lessons/types"

/**
 * Concrete requests (spec 47b), one or two per starter template. Each hop
 * travels a template connection (local ID `source->target`), forward or
 * back (the response). Texts live in `messages/*.json` under
 * `scenarios.<messageKey>`; generated from one source with both languages. In a template with two
 * scenarios, one person does both, writing first (spec 47c).
 */
export const TEMPLATE_SCENARIOS: readonly TemplateScenarios[] = [
  {
    templateId: "url-shortener",
    messageKey: "urlShortener",
    scenarios: [
      {
        id: "createLink",
        hops: [
          { edge: "browser->loadBalancer" },
          { edge: "loadBalancer->shortenApi" },
          { edge: "shortenApi->idGenerator" },
          { edge: "shortenApi->idGenerator", back: true },
          { edge: "shortenApi->urlStore" },
          { edge: "shortenApi->urlStore", back: true },
          { edge: "loadBalancer->shortenApi", back: true },
          { edge: "browser->loadBalancer", back: true },
        ],
      },
      {
        id: "openLink",
        hops: [
          { edge: "browser->loadBalancer" },
          { edge: "loadBalancer->redirectApi" },
          { edge: "redirectApi->urlCache" },
          { edge: "redirectApi->urlCache", back: true },
          { edge: "redirectApi->clickEvents" },
          { edge: "loadBalancer->redirectApi", back: true },
          { edge: "browser->loadBalancer", back: true },
          { edge: "clickEvents->analytics" },
        ],
      },
    ],
  },
  {
    templateId: "realtime-chat",
    messageKey: "realtimeChat",
    scenarios: [
      {
        id: "goesOnline",
        hops: [
          { edge: "mobileApp->loadBalancer" },
          { edge: "loadBalancer->gateway" },
          { edge: "gateway->presence" },
          { edge: "presence->presenceStore" },
        ],
      },
      {
        id: "sendMessage",
        hops: [
          { edge: "mobileApp->loadBalancer" },
          { edge: "loadBalancer->gateway" },
          { edge: "gateway->messageService" },
          { edge: "messageService->messageStore" },
          { edge: "messageService->roomEvents" },
          { edge: "gateway->messageService", back: true },
          { edge: "roomEvents->gateway" },
          { edge: "loadBalancer->gateway", back: true },
          { edge: "webApp->loadBalancer", back: true },
          { edge: "roomEvents->pushWorker" },
          { edge: "pushWorker->pushProvider" },
        ],
      },
    ],
  },
  {
    templateId: "checkout",
    messageKey: "checkout",
    scenarios: [
      {
        id: "placeOrder",
        hops: [
          { edge: "storefront->gateway" },
          { edge: "gateway->identity" },
          { edge: "gateway->identity", back: true },
          { edge: "gateway->orderService" },
          { edge: "orderService->orderDb" },
          { edge: "orderService->sagaCommands" },
          { edge: "gateway->orderService", back: true },
          { edge: "storefront->gateway", back: true },
          { edge: "sagaCommands->inventoryService" },
          { edge: "inventoryService->inventoryDb" },
          { edge: "inventoryService->orderEvents" },
          { edge: "sagaCommands->paymentService" },
          { edge: "paymentService->stripe" },
          { edge: "paymentService->orderEvents" },
          { edge: "orderEvents->orderService" },
        ],
      },
    ],
  },
  {
    templateId: "news-feed",
    messageKey: "newsFeed",
    scenarios: [
      {
        id: "post",
        hops: [
          { edge: "mobileApp->gateway" },
          { edge: "gateway->postService" },
          { edge: "postService->postStore" },
          { edge: "postService->newPosts" },
          { edge: "gateway->postService", back: true },
          { edge: "mobileApp->gateway", back: true },
          { edge: "newPosts->fanoutWorkers" },
          { edge: "fanoutWorkers->socialGraph" },
          { edge: "fanoutWorkers->socialGraph", back: true },
          { edge: "fanoutWorkers->timelineCache" },
        ],
      },
      {
        id: "readFeed",
        hops: [
          { edge: "mobileApp->gateway" },
          { edge: "gateway->feedService" },
          { edge: "feedService->timelineCache" },
          { edge: "feedService->timelineCache", back: true },
          { edge: "feedService->postCache" },
          { edge: "feedService->postCache", back: true },
          { edge: "gateway->feedService", back: true },
          { edge: "mobileApp->gateway", back: true },
        ],
      },
    ],
  },
  {
    templateId: "video-streaming",
    messageKey: "videoStreaming",
    scenarios: [
      {
        id: "upload",
        hops: [
          { edge: "creatorStudio->uploadApi" },
          { edge: "uploadApi->metadataDb" },
          { edge: "creatorStudio->uploadApi", back: true },
          { edge: "creatorStudio->rawUploads" },
          { edge: "rawUploads->transcodeJobs" },
          { edge: "transcodeJobs->transcoders" },
          { edge: "transcoders->segments" },
          { edge: "transcoders->metadataDb" },
        ],
      },
      {
        id: "watch",
        hops: [
          { edge: "viewerApp->videoApi" },
          { edge: "videoApi->metadataDb" },
          { edge: "videoApi->metadataDb", back: true },
          { edge: "viewerApp->videoApi", back: true },
          { edge: "viewerApp->cdn" },
          { edge: "cdn->segments" },
          { edge: "cdn->segments", back: true },
          { edge: "viewerApp->cdn", back: true },
        ],
      },
    ],
  },
  {
    templateId: "rate-limiter",
    messageKey: "rateLimiter",
    scenarios: [
      {
        id: "allowed",
        hops: [
          { edge: "apiClients->loadBalancer" },
          { edge: "loadBalancer->gateway" },
          { edge: "gateway->limitRules" },
          { edge: "gateway->limitRules", back: true },
          { edge: "gateway->tokenBuckets" },
          { edge: "gateway->tokenBuckets", back: true },
          { edge: "gateway->ordersService" },
          { edge: "gateway->ordersService", back: true },
          { edge: "loadBalancer->gateway", back: true },
          { edge: "apiClients->loadBalancer", back: true },
        ],
      },
      {
        id: "rejected",
        hops: [
          { edge: "apiClients->loadBalancer" },
          { edge: "loadBalancer->gateway" },
          { edge: "gateway->tokenBuckets" },
          { edge: "gateway->tokenBuckets", back: true },
          { edge: "loadBalancer->gateway", back: true },
          { edge: "apiClients->loadBalancer", back: true },
          { edge: "metrics->gateway", back: true },
        ],
      },
    ],
  },
  {
    templateId: "event-driven",
    messageKey: "eventDriven",
    scenarios: [
      {
        id: "placeOrder",
        hops: [
          { edge: "webApp->gateway" },
          { edge: "gateway->orderService" },
          { edge: "orderService->orderDb" },
          { edge: "gateway->orderService", back: true },
          { edge: "webApp->gateway", back: true },
          { edge: "orderService->orderEvents" },
          { edge: "orderEvents->billing" },
          { edge: "orderEvents->shipping" },
          { edge: "shipping->shippingDb" },
          { edge: "orderEvents->emails" },
          { edge: "emails->emailProvider" },
        ],
      },
    ],
  },
  {
    templateId: "monolith",
    messageKey: "monolith",
    scenarios: [
      {
        id: "loadPage",
        hops: [
          { edge: "browser->app" },
          { edge: "app->database" },
          { edge: "app->database", back: true },
          { edge: "browser->app", back: true },
        ],
      },
    ],
  },
]
