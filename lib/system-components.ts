import {
  AppWindow,
  Archive,
  ArrowLeftRight,
  Braces,
  BrickWallFire,
  CalendarClock,
  Cog,
  Container,
  CreditCard,
  Database,
  Gauge,
  Globe,
  HardDrive,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  Plug,
  Radio,
  ScrollText,
  Search,
  Server,
  Signpost,
  Smartphone,
  Split,
  SquareFunction,
  ToggleRight,
  User,
  UserCog,
  Vault,
  Warehouse,
  Waves,
  Waypoints,
  Webhook,
  Zap,
  type LucideIcon,
} from "lucide-react"

import type { ShapeSize } from "@/lib/canvas-shapes"
import type { ComponentKind, NodeColor, NodeShape } from "@/types/canvas"

/**
 * The system component catalog (spec 37): what a node can be, with the
 * industry-standard shape, color, size and icon of each kind. Databases and
 * storage are cylinders, queues and streams the horizontal "queue" shape,
 * traffic routers hexagons, people circles, clients rectangles with a device
 * icon, external services dashed rectangles.
 *
 * Names are translated in `messages/*.json` under
 * `canvas.components.kinds.<id>`. `keywords` are what the library search
 * matches, in both languages whatever the UI language (so "file d'attente"
 * finds the queue in English too): the English and French names (kept equal
 * to the messages by `npm run canvas:check`) plus common aliases.
 */

export const COMPONENT_CATEGORIES = [
  "clients",
  "edge",
  "compute",
  "data",
  "messaging",
  "platform",
  "external",
] as const

export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number]

export interface ComponentKindDefinition {
  id: ComponentKind
  category: ComponentCategory
  shape: NodeShape
  color: NodeColor
  size: ShapeSize
  icon: LucideIcon
  /** Dashed outline: services run by someone else. */
  dashed?: boolean
  /** Search terms: English name, French name, aliases. */
  keywords: readonly string[]
}

/** Default color per category: one color per kind of component. */
const CATEGORY_COLORS: Record<ComponentCategory, NodeColor> = {
  clients: "green",
  edge: "teal",
  compute: "blue",
  data: "orange",
  messaging: "pink",
  platform: "neutral",
  external: "purple",
}

const SIZES = {
  rectangle: { width: 160, height: 80 },
  person: { width: 120, height: 120 },
  router: { width: 160, height: 96 },
  pill: { width: 168, height: 72 },
  store: { width: 150, height: 140 },
  queue: { width: 180, height: 80 },
} as const satisfies Record<string, ShapeSize>

type KindEntry = Omit<ComponentKindDefinition, "id" | "category" | "color" | "dashed">

function kinds(
  category: ComponentCategory,
  entries: Partial<Record<ComponentKind, KindEntry>>,
): ComponentKindDefinition[] {
  return Object.entries(entries).map(([id, entry]) => ({
    id: id as ComponentKind,
    category,
    color: CATEGORY_COLORS[category],
    ...(category === "external" && { dashed: true }),
    ...(entry as KindEntry),
  }))
}

const rectangle = (icon: LucideIcon, keywords: string[]): KindEntry => ({
  shape: "rectangle",
  size: SIZES.rectangle,
  icon,
  keywords,
})
const person = (icon: LucideIcon, keywords: string[]): KindEntry => ({
  shape: "circle",
  size: SIZES.person,
  icon,
  keywords,
})
const router = (icon: LucideIcon, keywords: string[]): KindEntry => ({
  shape: "hexagon",
  size: SIZES.router,
  icon,
  keywords,
})
const store = (icon: LucideIcon, keywords: string[]): KindEntry => ({
  shape: "cylinder",
  size: SIZES.store,
  icon,
  keywords,
})
const queue = (icon: LucideIcon, keywords: string[]): KindEntry => ({
  shape: "queue",
  size: SIZES.queue,
  icon,
  keywords,
})

/** Every kind, in library order (category, then the order below). */
export const COMPONENT_CATALOG: readonly ComponentKindDefinition[] = [
  ...kinds("clients", {
    "web-app": rectangle(AppWindow, ["Web app", "Application web", "frontend", "browser", "navigateur", "site", "spa"]),
    "mobile-app": rectangle(Smartphone, ["Mobile app", "Application mobile", "phone", "téléphone", "ios", "android"]),
    "desktop-app": rectangle(Monitor, ["Desktop app", "Application de bureau", "client lourd"]),
    user: person(User, ["User", "Utilisateur", "actor", "acteur", "client", "customer", "person", "personne"]),
    admin: person(UserCog, ["Admin", "administrateur", "operator", "opérateur", "back office"]),
  }),
  ...kinds("edge", {
    dns: rectangle(Signpost, ["DNS", "domain", "domaine", "name server", "route 53"]),
    cdn: rectangle(Globe, ["CDN", "content delivery network", "edge cache", "réseau de diffusion"]),
    "load-balancer": router(Split, ["Load balancer", "lb", "alb", "nlb", "répartiteur de charge", "équilibreur de charge"]),
    "api-gateway": router(Waypoints, ["API gateway", "passerelle API", "gateway", "passerelle"]),
    "reverse-proxy": router(ArrowLeftRight, ["Reverse proxy", "Proxy inverse", "proxy", "ingress"]),
    firewall: rectangle(BrickWallFire, ["Firewall / WAF", "Pare-feu / WAF", "firewall", "pare-feu", "waf"]),
    vpn: rectangle(Lock, ["VPN", "tunnel", "private network", "réseau privé"]),
  }),
  ...kinds("compute", {
    service: rectangle(Server, ["Service", "microservice", "backend", "api", "server", "serveur"]),
    function: { ...rectangle(SquareFunction, ["Serverless function", "Fonction serverless", "lambda", "faas", "function", "fonction"]), shape: "pill", size: SIZES.pill },
    worker: rectangle(Cog, ["Worker", "background job", "tâche de fond", "consumer", "consommateur"]),
    "cron-job": rectangle(CalendarClock, ["Cron job", "Tâche planifiée", "cron", "scheduler", "planificateur", "batch"]),
    container: rectangle(Container, ["Container", "Conteneur", "pod", "docker"]),
  }),
  ...kinds("data", {
    "sql-database": store(Database, ["SQL database", "Base SQL", "relational", "relationnelle", "rdbms", "db", "bdd", "base de données"]),
    "nosql-database": store(Braces, ["NoSQL database", "Base NoSQL", "document", "key-value", "clé-valeur", "db", "bdd", "base de données"]),
    cache: store(Zap, ["Cache", "in-memory", "en mémoire", "key-value", "clé-valeur"]),
    "search-index": store(Search, ["Search index", "Index de recherche", "search", "recherche", "full-text", "plein texte"]),
    "object-storage": store(Archive, ["Object storage", "Stockage objet", "blob", "bucket", "files", "fichiers"]),
    "data-warehouse": store(Warehouse, ["Data warehouse", "Entrepôt de données", "analytics", "analytique", "olap", "data lake"]),
    "file-system": store(HardDrive, ["File system", "Système de fichiers", "disk", "disque", "volume", "nfs"]),
  }),
  ...kinds("messaging", {
    "message-queue": queue(Inbox, ["Message queue", "File de messages", "queue", "file d'attente", "mq"]),
    "event-stream": queue(Waves, ["Event stream", "Flux d'événements", "stream", "streaming", "log", "événements"]),
    "pubsub-topic": queue(Radio, ["Pub/sub topic", "Topic pub/sub", "pubsub", "topic", "broadcast", "diffusion"]),
    webhook: rectangle(Webhook, ["Webhook", "callback", "rappel http"]),
  }),
  ...kinds("platform", {
    "auth-provider": rectangle(KeyRound, ["Auth provider", "Fournisseur d'identité", "identity", "identité", "auth", "sso", "idp", "oauth", "login", "connexion"]),
    "secrets-manager": rectangle(Vault, ["Secrets manager", "Gestionnaire de secrets", "secrets", "kms", "keys", "clés"]),
    monitoring: rectangle(Gauge, ["Monitoring", "Supervision", "metrics", "métriques", "observability", "observabilité", "alerting", "alertes"]),
    logging: rectangle(ScrollText, ["Logging", "Journalisation", "logs", "journaux", "traces"]),
    "feature-flags": rectangle(ToggleRight, ["Feature flags", "flags", "toggles", "rollout", "déploiement progressif"]),
  }),
  ...kinds("external", {
    "third-party-api": rectangle(Plug, ["Third-party API", "API tierce", "external", "externe", "saas", "partner", "partenaire"]),
    "payment-provider": rectangle(CreditCard, ["Payment provider", "Prestataire de paiement", "payment", "paiement", "billing", "facturation", "psp"]),
    "messaging-provider": rectangle(Mail, ["Email / SMS provider", "Fournisseur e-mail / SMS", "email", "e-mail", "sms", "notifications", "mail"]),
  }),
]

const KINDS_BY_ID = new Map(COMPONENT_CATALOG.map((kind) => [kind.id, kind]))

/** The catalog entry of a kind. */
export function componentKindOf(kind: ComponentKind): ComponentKindDefinition {
  const definition = KINDS_BY_ID.get(kind)
  if (!definition) throw new Error(`Unknown component kind "${kind}"`)
  return definition
}

/** The English name of a kind (its first keyword), for AI prompts. */
export function componentKindName(kind: ComponentKind): string {
  return componentKindOf(kind).keywords[0]
}

