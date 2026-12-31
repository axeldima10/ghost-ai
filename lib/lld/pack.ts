import type { BuildPackLayout } from "@/lib/build-pack-input"
import { toFeatureSlug, type BuildPackFeature } from "@/lib/build-pack-plan"
import type { Locale } from "@/lib/i18n/config"
import { designBasisHash, designBasisOf } from "@/lib/lld/basis"
import { designableComponents, lldCanvasOf, type LldCanvas } from "@/lib/lld/canvas"
import { relinkFlow } from "@/lib/lld/flows"
import { designMarkdown, flowsMarkdown } from "@/lib/lld/markdown"
import type { ComponentDesignDoc, DesignFlowSet } from "@/lib/lld/schema"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

// Low-level designs in the build pack (spec 53, decision L5): one file per
// designed component plus `flows.md`, the contracts each feature spec
// builds (written with code, so none can be left out), the components
// without a design in the progress tracker, when to read the files in
// AGENTS.md, and out-of-date designs named in the overview. Pure, shared by
// the task and `npm run pack:check`.

/** The designs a pack is built with: the latest of each component on the canvas. */
export interface PackDesigns {
  items: ReadonlyArray<{ doc: ComponentDesignDoc; stale: boolean }>
  flows: DesignFlowSet | null
  canvas: LldCanvas
}

/**
 * The designs of the components still on the canvas, in canvas order, each
 * marked out of date when its basis no longer matches; the flows' steps
 * matched to the canvas again. Null when the project has no design.
 */
export function packDesignsOf(
  nodes: readonly Pick<CanvasNode, "id" | "type" | "data">[],
  edges: readonly Pick<CanvasEdge, "id" | "source" | "target" | "data">[],
  latest: ReadonlyArray<{ record: { basisHash: string }; doc: ComponentDesignDoc }>,
  flows: DesignFlowSet | null,
): PackDesigns | null {
  if (latest.length === 0) return null
  const canvas = lldCanvasOf(nodes, edges)
  const byNode = new Map(latest.map((item) => [item.doc.nodeId, item]))
  const items = designableComponents(canvas).flatMap((component) => {
    const item = byNode.get(component.id)
    if (!item) return []
    const basis = designBasisOf(nodes, edges, component.id)
    return [{ doc: item.doc, stale: !basis || designBasisHash(basis) !== item.record.basisHash }]
  })
  if (items.length === 0) return null
  const relinked = flows ? { ...flows, flows: flows.flows.map((flow) => relinkFlow(flow, canvas)) } : null
  return { items, flows: relinked, canvas }
}

/** Designable components on the canvas without a design, by name. */
export function undesignedComponentNames(canvas: LldCanvas, designs: PackDesigns | null): string[] {
  const designed = new Set(designs?.items.map((item) => item.doc.nodeId) ?? [])
  return designableComponents(canvas)
    .filter((component) => !designed.has(component.id))
    .map((component) => component.name)
}

export function lldDir(layout: BuildPackLayout): string {
  return layout === "split" ? "context/lld" : "lld"
}

export function lldFlowsPath(layout: BuildPackLayout): string {
  return `${lldDir(layout)}/flows.md`
}

/** Each designed component's file path, unique (`url-store.md`, `url-store-2.md`). */
export function lldFilePaths(layout: BuildPackLayout, designs: PackDesigns): Map<string, string> {
  const used = new Set<string>(["flows"])
  const paths = new Map<string, string>()
  for (const { doc } of designs.items) {
    const base = toFeatureSlug(designs.canvas.components.get(doc.nodeId)?.name ?? doc.name) || toFeatureSlug(doc.nodeId) || "component"
    let slug = base
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`
    used.add(slug)
    paths.set(doc.nodeId, `${lldDir(layout)}/${slug}.md`)
  }
  return paths
}

/** The `lld` files of a pack, components in canvas order then `flows.md`. */
export function lldPackFiles(
  layout: BuildPackLayout,
  designs: PackDesigns,
  locale: Locale,
): Array<{ path: string; content: string }> {
  if (designs.items.length === 0) return []
  const paths = lldFilePaths(layout, designs)
  const docs = designs.items.map((item) => item.doc)
  const files = designs.items.map(({ doc, stale }) => ({
    path: paths.get(doc.nodeId) as string,
    content: designMarkdown(doc, {
      locale,
      canvas: designs.canvas,
      flows: designs.flows,
      state: stale ? "stale" : "fresh",
      designs: docs,
    }),
  }))
  files.push({ path: lldFlowsPath(layout), content: flowsMarkdown(designs.flows, { locale, canvas: designs.canvas, designs: docs }) })
  return files
}

/** A design's contracts as short lines: endpoints, entities and keys, messages and events, operations. */
export function contractLines(doc: ComponentDesignDoc): string[] {
  const code = (text: string) => `\`${text.replace(/`/g, "'").replace(/\s+/g, " ").trim()}\``
  switch (doc.designType) {
    case "service":
      return [
        ...doc.content.endpoints.map((endpoint) => `${code(`${endpoint.method} ${endpoint.path}`)}: ${endpoint.summary}`),
        ...doc.content.eventsPublished.map((event) => `${code(event.event)} → ${event.topic}`),
      ]
    case "data":
      return [
        ...doc.content.entities.map(
          (entity) => `${code(entity.name)} (${entity.fields.map((field) => `${field.name}: ${field.type}`).join(", ")})`,
        ),
        ...doc.content.cacheKeys.map((key) => `${code(key.pattern)}: ${key.value}`),
        ...doc.content.storagePaths.map((path) => `${code(path.pattern)}: ${path.contents}`),
      ]
    case "messaging":
      return doc.content.messages.map(
        (message) => `${code(message.name)} (${message.fields.map((field) => `${field.name}: ${field.type}`).join(", ")})`,
      )
    case "integration":
      return doc.content.operations.map((operation) => `${code(operation.name)}: ${operation.purpose}`)
    case "edge":
      return doc.content.routes.map((route) => `${code(route.match)} → ${route.target}`)
    case "client":
      return doc.content.screens.map((screen) => `${screen.name}: ${screen.calls.map((call) => code(call.endpoint)).join(", ")}`)
  }
}

const TEXT: Record<
  Locale,
  {
    contracts: string
    contractsIntro: string
    designFile: string
    undesigned: string
    undesignedIntro: string
    lldTitle: string
    lldRules: (dir: string, flows: string) => string[]
    stale: string
    staleIntro: string
  }
> = {
  en: {
    contracts: "Contracts",
    contractsIntro: "Copied from the low-level designs of the components this feature builds. Keep these names exactly.",
    designFile: "design",
    undesigned: "Components without a low-level design",
    undesignedIntro: "Their details are \"To define\" in the feature specs until they are designed:",
    lldTitle: "Low-level designs",
    lldRules: (dir, flows) => [
      `\`${dir}/\` holds one file per designed component (its API, data, messages, rules and open questions) and \`${flows}\` (the request flows, step by step).`,
      "Before building a component, read its design file and the flows it takes part in; use the names it defines (endpoints, entities, fields, events) exactly.",
      "A design's open questions and inconsistencies are decided with the team, never guessed; record the decision in the progress tracker.",
      "When the code must differ from a design, update the design file first.",
    ],
    stale: "Out-of-date designs",
    staleIntro: "The canvas changed after these designs were written; check them against the architecture before building:",
  },
  fr: {
    contracts: "Contrats",
    contractsIntro: "Copiés des conceptions détaillées des composants que cette fonctionnalité construit. Gardez ces noms tels quels.",
    designFile: "conception",
    undesigned: "Composants sans conception détaillée",
    undesignedIntro: "Leurs détails restent « À définir » dans les spécifications tant qu'ils ne sont pas conçus :",
    lldTitle: "Conceptions détaillées",
    lldRules: (dir, flows) => [
      `\`${dir}/\` contient un fichier par composant conçu (son API, ses données, ses messages, ses règles et ses questions ouvertes) et \`${flows}\` (les flux de requêtes, étape par étape).`,
      "Avant de construire un composant, lisez son fichier de conception et les flux auxquels il participe ; utilisez exactement les noms qu'il définit (points d'accès, entités, champs, événements).",
      "Les questions ouvertes et les incohérences d'une conception se décident avec l'équipe, sans jamais deviner ; notez la décision dans le suivi d'avancement.",
      "Quand le code doit s'écarter d'une conception, mettez d'abord le fichier de conception à jour.",
    ],
    stale: "Conceptions périmées",
    staleIntro: "Le canevas a changé après ces conceptions ; vérifiez-les par rapport à l'architecture avant de construire :",
  },
}

/** A feature spec's "Contracts" section, or "" when none of its components is designed. */
export function contractsSection(
  locale: Locale,
  layout: BuildPackLayout,
  feature: Pick<BuildPackFeature, "components">,
  designs: PackDesigns,
): string {
  const t = TEXT[locale]
  const paths = lldFilePaths(layout, designs)
  const blocks = feature.components.flatMap((id) => {
    const item = designs.items.find((entry) => entry.doc.nodeId === id)
    if (!item) return []
    const name = designs.canvas.components.get(id)?.name ?? item.doc.name
    const lines = contractLines(item.doc)
    return [
      [`### ${name} (${t.designFile}: \`${paths.get(id)}\`)`, "", ...(lines.length > 0 ? lines.map((line) => `- ${line}`) : ["- —"])].join("\n"),
    ]
  })
  if (blocks.length === 0) return ""
  return [`## ${t.contracts}`, "", t.contractsIntro, "", blocks.join("\n\n"), ""].join("\n")
}

/** The tracker's list of designable components without a design, or "". */
export function undesignedSection(locale: Locale, names: readonly string[], level: 1 | 2 = 1): string {
  if (names.length === 0) return ""
  const t = TEXT[locale]
  return [`${"#".repeat(level + 1)} ${t.undesigned}`, "", t.undesignedIntro, "", ...names.map((name) => `- ${name}`), ""].join("\n")
}

/** AGENTS.md's section on when to read the `lld` files, or "" without designs. */
export function agentsLldSection(locale: Locale, layout: BuildPackLayout, designs: PackDesigns): string {
  if (designs.items.length === 0) return ""
  const t = TEXT[locale]
  return [`## ${t.lldTitle}`, "", ...t.lldRules(lldDir(layout), lldFlowsPath(layout)).map((rule) => `- ${rule}`), ""].join("\n")
}

/** The overview's note on out-of-date designs, or "" when all are up to date. */
export function staleDesignsSection(locale: Locale, designs: PackDesigns): string {
  const names = designs.items
    .filter((item) => item.stale)
    .map((item) => designs.canvas.components.get(item.doc.nodeId)?.name ?? item.doc.name)
  if (names.length === 0) return ""
  const t = TEXT[locale]
  return [`## ${t.stale}`, "", t.staleIntro, "", ...names.map((name) => `- ${name}`), ""].join("\n")
}

/**
 * The designs as the model reads them: the designed components with their
 * contracts (and their pack file, given a layout), and those without a
 * design. Used by every build pack file call and by the technical spec.
 */
export function describeDesignsForPack(
  designs: PackDesigns | null,
  layout: BuildPackLayout | null,
  undesigned: readonly string[],
): string {
  if (!designs || designs.items.length === 0) return "(no component has a low-level design yet)"
  const paths = layout ? lldFilePaths(layout, designs) : new Map<string, string>()
  const blocks = designs.items.map(({ doc, stale }) => {
    const name = designs.canvas.components.get(doc.nodeId)?.name ?? doc.name
    const lines = contractLines(doc)
    return [
      `- ${doc.nodeId} (${name})${paths.has(doc.nodeId) ? `, file \`${paths.get(doc.nodeId)}\`` : ""}${stale ? ", out of date" : ""}: ${doc.summary}`,
      ...lines.slice(0, 40).map((line) => `  - ${line}`),
    ].join("\n")
  })
  const missing = undesigned.length > 0 ? `\nComponents without a design: ${undesigned.join(", ")}.` : ""
  return `${blocks.join("\n")}${missing}`
}
