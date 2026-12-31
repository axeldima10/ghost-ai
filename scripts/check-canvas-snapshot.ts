/**
 * Canvas snapshot round-trip check (`npm run canvas:check`).
 *
 * - starter templates (spec 42): eight of them with category, level, tags
 *   and exactly the canvas messages they use; each survives
 *   `toCanvasSnapshot` → JSON → `parseCanvasSnapshot` unchanged in English
 *   and French with nothing cut; they use catalog parts and labeled flows,
 *   have zones and 1–3 notes, and the design review finds nothing to fix;
 *   imports get fresh IDs with zones kept, and "Add to canvas" lands to the
 *   right of existing content;
 * - a canvas saved before spec 36 (legacy fill hexes, any letter case) loads
 *   with the matching palette names, and saving live nodes that still hold a
 *   hex writes names;
 * - unknown colors are rejected;
 * - the spec request schema accepts legacy and new colors;
 * - Sketch strokes are the same for the same node and differ between nodes;
 * - system components (spec 37): `kind` / `tech` / `description` survive a
 *   round-trip, nodes without them save exactly as before, invalid values
 *   are rejected, the catalogs are consistent with the messages, the
 *   library search finds English, French and technology names, and only
 *   CC0 logos are used.
 * - edge semantics (spec 38): `flow` / `protocol` / `routing` / `stroke` /
 *   `arrowheads` / `note` survive a round-trip, label-only edges save
 *   exactly as before, invalid values are rejected and long texts cut, the
 *   style follows the flow, protocol presets resolve, new edges copy the
 *   last used style and start async from queues, and the spec prompt
 *   describes connections.
 * - properties panel (spec 39): `textSize`, `locked` and the layer
 *   (`zIndex`) survive a round-trip and are written only when set, invalid
 *   values are rejected, and the panel's edit rules hold (kind, technology,
 *   protocol, text size, layers, duplicate, direction, shared values).
 * - reattaching connections (spec 39a): a moved end keeps the connection's
 *   ID and data; drops on the same node or with nothing changed are refused.
 * - brand logos and icon display (37a): every logo's brand color reads on
 *   every node fill of both themes, `display` survives a round-trip and is
 *   written only when `icon`, only components can be shown as an icon, and
 *   switching resizes around the center.
 * - zones and notes (spec 40): zones, notes and free text survive a
 *   round-trip with their parents, zones come before their children, a
 *   missing or non-zone parent, a loop and nesting past 3 levels are
 *   rejected on load and repaired on save, grouping / ungrouping / dropping
 *   into a zone / deleting a zone keep everything where it is drawn,
 *   duplicates follow their zone, and the spec prompt lists zones and notes.
 * - delight pass (spec 43): copy / paste lifts items out of zones that are
 *   not copied, keeps the edges between them, gives fresh IDs and moves each
 *   paste further; foreign or broken clipboard text is ignored; alignment
 *   guides snap edges and centers within the threshold only; the shortcuts
 *   table matches the keys the canvas handles and every row of the sheet
 *   has a label in both languages; the palette search is bilingual and fuzzy.
 * - play mode and animated export (spec 47): entry points (no incoming
 *   connection, two-way counting both ways, or a client) left to right;
 *   steps breadth-first in arrow order, sync / stream / async / replication
 *   / dependency then target position; each connection once (cycles stop);
 *   two-way and start-only arrows; the 40-step limit; zones, notes and text
 *   left out; every template plays every reachable connection once; step
 *   timing, the GIF / MP4 duration cuts and the file names; the P key.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { alignToNeighbors } from "@/lib/alignment-guides"
import { computeFlows, flowSlug, MAX_FLOW_STEPS, type FlowEdge, type FlowNode } from "@/lib/canvas-flows"
import { playHighlightOf, type PlayMode } from "@/hooks/use-play-mode"
import {
  ADDITIONS_STEP_ID,
  findLessons,
  learnedAt,
  lessonFrameAt,
  MAX_CARD_LINES,
  MAX_LESSON_METRICS,
  MAX_LESSON_STEPS,
  metricAt,
  MIN_LESSON_METRICS,
  MIN_LESSON_STEPS,
  TEMPLATE_LESSONS,
  TEMPLATE_SCENARIOS,
  findScenarioFlows,
  playableFlows,
  MAX_SCENARIO_HOPS,
  MIN_SCENARIO_HOPS,
  SCENARIO_READ_MS,
  hopMessage,
  lessonTechnologies,
  type HopMessage,
} from "@/lib/lessons"
import { isRequestLabel, isVagueLabel } from "@/lib/request-label"
import { slotTechnologies, STORE_DIALECTS } from "@/lib/starter-templates/stacks"
import { packetProgress, stepDurationMs, STEP_TRAVEL_MS } from "@/lib/flow-timing"
import { gifDelayMs, MAX_VIDEO_SECONDS, VIDEO_SPEEDS } from "@/lib/video/formats"
import {
  exportIdOfFlow,
  exportSources,
  LESSON_MAX_MS,
  LESSON_MIN_MS,
  lessonReadMs,
  loopPeriodMs,
  storyFromFlows,
  storyFromLesson,
  storyTimeline,
  STORY_END_SECONDS,
  STORY_INTERLUDE_SECONDS,
  STORY_TITLE_SECONDS,
} from "@/lib/story"
import { videoFileName } from "@/lib/video/files"
import { copySelection, pastedItems, readClipboard } from "@/lib/canvas-clipboard"
import { commandScore } from "@/lib/command-search"
import { cssTimeToMs } from "@/lib/edge-draw-in"
import { ALL_ITEMS, libraryItemTerms } from "@/lib/component-library"
import { matchesShortcut, shortcutSheet, SHORTCUT_GROUPS } from "@/lib/shortcuts"

import enMessages from "@/messages/en.json"
import frMessages from "@/messages/fr.json"
import {
  applyStack,
  CANVAS_TEMPLATES,
  parseTemplateStack,
  STACK_CLOUDS,
  STACK_DATA,
  STACK_LANGUAGES,
  STACK_MOBILE,
  STACK_WEB,
  type TemplateStack,
  instantiateTemplate,
  localizeTemplate,
  placeBeside,
  TEMPLATE_CATEGORIES,
  TEMPLATE_LEARN_KEYS,
  TEMPLATE_LEVELS,
  TEMPLATE_TAGS,
  type CanvasTemplate,
  type TemplateText,
} from "@/lib/starter-templates"
import { createCanvasEdge, reconnectedEdge } from "@/lib/canvas-edges"
import {
  EDGE_PROTOCOLS,
  edgeProtocolName,
  findEdgeProtocol,
  storedEdgeProtocol,
} from "@/lib/edge-protocols"
import {
  edgeArrowheadsOf,
  edgeRoutingOf,
  edgeStrokeOf,
  isEdgeAnimated,
} from "@/lib/edge-style"
import { sketchEdgePath } from "@/lib/sketch-paths"
import { geometryEdgeOf, geometryNodesOf } from "@/components/editor/use-edge-geometry"
import {
  anchorAt,
  bendThrough,
  dropAnchor,
  END_GAP,
  labelPositionAt,
  labelPositionPoint,
  layoutEdges,
  outlinePoint,
  type GeometryEdge,
  type GeometryNode,
} from "@/lib/edge-geometry"
import { getBezierPath, getSmoothStepPath, getStraightPath, Position } from "@xyflow/react"
import {
  EDGE_LABEL_MAX_WIDTH,
  labelBox,
  pathPoints,
  placeLabels,
  placeLabelsAround,
  segmentHitsBox,
  zoneTitleBox,
  type Box as LayoutBox,
  type LabelInput,
} from "@/lib/edge-label-layout"
import {
  createComponentNode,
  parseComponentPlacement,
  searchLibrary,
} from "@/lib/component-library"
import { parseCanvasSnapshot, toCanvasSnapshot } from "@/lib/canvas-snapshot"
import {
  DUPLICATE_OFFSET,
  duplicateItems,
  editableNodes,
  displayBox,
  restackLayers,
  reversedEdge,
  reversedEdgeData,
  sharedValue,
  withEdgeNote,
  withEdgeProtocol,
  withNodeDescription,
  withNodeDisplay,
  withNodeKind,
  withNodeLocked,
  withNodeTech,
  withNodeTextSize,
} from "@/lib/selection-edits"
import { nodeColorOf, toNodeColorName } from "@/lib/node-colors"
import { contrastRatio, LOGO_MIN_CONTRAST, logoColors } from "@/lib/brand-colors"
import { ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { nodeDisplayOf } from "@/lib/node-appearance"
import { iconTileSize } from "@/components/editor/node-shape"
import { sketchShapePaths } from "@/lib/sketch-paths"
import { specRequestSchema } from "@/lib/spec-input"
import { COMPONENT_CATALOG, componentKindOf } from "@/lib/system-components"
import { CLOUD_PROVIDERS, findTechnology, TECHNOLOGIES } from "@/lib/technologies"
import { TECH_ICON_SOURCES, TECH_ICONS } from "@/lib/generated/tech-icons"
import { KIND_ICON_DRAWINGS } from "@/components/editor/kind-icons"
import { describeCanvasForSpec, SPEC_SECTIONS, specInstructions } from "@/trigger/spec/instructions"
import {
  applyDesignReview,
  createCanvasTools,
  createRunChanges,
  createTally,
  describeCanvas,
  type FlowWriter,
} from "@/trigger/design/canvas-tools"
import { designInstructions } from "@/trigger/design/instructions"
import { createNoteNode, createTextNode, estimateNoteHeight, isZoneNode } from "@/lib/canvas-nodes"
import { fontClassOf, resolvedFont } from "@/lib/canvas-fonts"
import { getCanvasPreferences, setCanvasPreference } from "@/lib/canvas-preferences"
import { boxesOverlap, hasDesignIssues, reviewDesign, withLayoutSizes } from "@/lib/design-review"
import {
  adoptionOf,
  groupIntoZone,
  itemsLeftInside,
  normalizeHierarchy,
  planZoneDeletion,
  readHierarchy,
  ungroupZone,
  withPlacement,
} from "@/lib/canvas-zones"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  COMPONENT_KINDS,
  LEGACY_NODE_FILLS,
  NODE_COLOR_NAMES,
  CANVAS_NOTE_TYPE,
  CANVAS_ZONE_TYPE,
  type CanvasEdge,
  type CanvasNode as CanvasNode2,
  type ComponentNode,
  type ComponentNode as CanvasNode,
  type NoteNode,
  type ZoneNode,
} from "@/types/canvas"

let checks = 0
function check(name: string, run: () => void) {
  run()
  checks += 1
  console.log(`ok - ${name}`)
}

/** Checks that need to await (the design tools); run in order at the end. */
const asyncChecks: [string, () => Promise<void>][] = []
function checkAsync(name: string, run: () => Promise<void>) {
  asyncChecks.push([name, run])
}

function legacyNode(id: string, color: string): Record<string, unknown> {
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: 0, y: 0 },
    width: 160,
    height: 80,
    data: { label: id, color, shape: "rectangle" },
  }
}

// ---------------------------------------------------------------------------
// Starter templates (spec 42)

type MessageTree = { [key: string]: string | MessageTree }

/** Fills a message's {arguments}, failing on one without a value. */
function fillText(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    assert.ok(values[name], `no value for {${name}} in "${text}"`)
    return values[name]
  })
}

/** A template's canvas text in one language, failing on a missing key. */
function templateText(messages: MessageTree, template: CanvasTemplate): TemplateText {
  const items = (messages.editor as MessageTree).templates as MessageTree
  const own = (items.items as MessageTree)[template.messageKey] as MessageTree | undefined
  assert.ok(own, `${template.id}: no messages`)
  const canvas = own.canvas as MessageTree
  return (key, values) => {
    const text = canvas[key]
    assert.equal(typeof text, "string", `${template.id}: missing canvas message "${key}"`)
    return fillText(text as string, values)
  }
}

/** Every message key a template's canvas uses. */
function canvasKeysOf(template: CanvasTemplate): Set<string> {
  const keys = new Set<string>()
  localizeTemplate(template, (key) => {
    keys.add(key)
    return key
  })
  return keys
}

const LOCALES = [
  ["en", enMessages as unknown as MessageTree],
  ["fr", frMessages as unknown as MessageTree],
] as const

check("eight templates with category, level, tags and gallery messages", () => {
  assert.equal(CANVAS_TEMPLATES.length, 8)
  assert.equal(new Set(CANVAS_TEMPLATES.map((template) => template.id)).size, 8)
  for (const template of CANVAS_TEMPLATES) {
    assert.ok(TEMPLATE_CATEGORIES.includes(template.category), template.id)
    assert.ok(TEMPLATE_LEVELS.includes(template.level), template.id)
    assert.ok(template.tags.length > 0 && template.tags.every((tag) => TEMPLATE_TAGS.includes(tag)), template.id)
    for (const [locale, messages] of LOCALES) {
      const own = ((messages.editor as MessageTree).templates as MessageTree).items as MessageTree
      const item = own[template.messageKey] as MessageTree
      for (const key of ["name", "description", ...TEMPLATE_LEARN_KEYS]) {
        assert.ok(typeof item[key] === "string" && item[key] !== "", `${locale} ${template.id}.${key}`)
      }
      // No leftover canvas text the template does not use.
      assert.deepEqual(
        Object.keys(item.canvas as MessageTree).sort(),
        [...canvasKeysOf(template)].sort(),
        `${locale} ${template.id} canvas messages`,
      )
    }
  }
  for (const category of TEMPLATE_CATEGORIES) {
    assert.ok(CANVAS_TEMPLATES.some((template) => template.category === category), category)
  }
})

check("templates round-trip unchanged in both languages", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const [locale, messages] of LOCALES) {
      const diagram = localizeTemplate(template, templateText(messages, template))
      const saved = toCanvasSnapshot(diagram.nodes, diagram.edges)
      const loaded = parseCanvasSnapshot(JSON.parse(JSON.stringify(saved)))
      assert.ok(loaded, `${locale} ${template.id} does not parse`)
      assert.deepEqual(loaded, saved, `${locale} ${template.id}`)
      // Nothing was cut to fit a limit.
      assert.deepEqual(saved, toCanvasSnapshot(loaded.nodes, loaded.edges))
      assert.deepEqual(diagram.nodes.map((node) => node.data), saved.nodes.map((node) => node.data), `${locale} ${template.id} cut`)
      assert.deepEqual(diagram.edges.map((edge) => edge.data), saved.edges.map((edge) => edge.data), `${locale} ${template.id} cut`)
      for (const node of saved.nodes) {
        if (node.type === CANVAS_NODE_TYPE || node.type === CANVAS_ZONE_TYPE) {
          assert.ok(NODE_COLOR_NAMES.includes(node.data.color as never), node.id)
        }
      }
    }
  }
})

check("templates draw like a senior engineer: catalog parts, labeled flows, zones, 1–3 notes", () => {
  for (const template of CANVAS_TEMPLATES) {
    const components = template.nodes.filter((node) => node.type === CANVAS_NODE_TYPE)
    for (const node of components) {
      assert.ok(node.data.kind, `${template.id}/${node.id} has no kind`)
      // Clients may stay generic ("Browser"); everything behind them says what runs it.
      if (componentKindOf(node.data.kind).category !== "clients") {
        assert.ok(node.data.tech || node.data.description, `${template.id}/${node.id} has no tech or description`)
      }
      if (node.data.tech) assert.ok(findTechnology(node.data.tech), `${template.id}/${node.id} tech`)
    }
    assert.ok(components.some((node) => node.data.tech), `${template.id} uses no technology`)
    for (const edge of template.edges) {
      assert.ok(edge.data?.label && edge.data.flow && edge.data.protocol, `${template.id}/${edge.id}`)
    }
    assert.ok(template.nodes.some((node) => node.type === CANVAS_ZONE_TYPE), `${template.id} has no zone`)
    const notes = template.nodes.filter((node) => node.type === CANVAS_NOTE_TYPE).length
    assert.ok(notes >= 1 && notes <= 3, `${template.id} has ${notes} notes`)
  }
  // At least one template shows asynchronous work.
  assert.ok(CANVAS_TEMPLATES.some((template) => template.edges.some((edge) => edge.data?.flow === "async")))
})

check("templates have no overlaps or zone conflicts in either language", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const [locale, messages] of LOCALES) {
      const { nodes, edges } = localizeTemplate(template, templateText(messages, template))
      const touched = { nodes: new Set(nodes.map((node) => node.id)), edges: new Set(edges.map((edge) => edge.id)) }
      const review = reviewDesign(nodes, edges, touched)
      assert.ok(!hasDesignIssues(review.issues), `${locale} ${template.id}: ${review.details.join("; ")}`)
      assert.deepEqual(review.changed, [], `${locale} ${template.id} needed fixes: ${review.changed.join(", ")}`)
    }
  }
})

// ---------------------------------------------------------------------------
// Stacks (spec 51)

/** The stacks that change a template's drawing: labels follow cloud and store. */
function stacksOf(template: CanvasTemplate): TemplateStack[] {
  const hasStore = Object.values(template.slots).includes("mainStore")
  return STACK_CLOUDS.flatMap((cloud) =>
    (hasStore ? STACK_DATA : [template.stack.data]).map((data) => ({ ...template.stack, cloud, data })),
  )
}

check("stacks: every slot becomes a catalog technology, of one kind family, in every stack", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const [id, slot] of Object.entries(template.slots)) {
      const node = template.nodes.find((item) => item.id === id) as ComponentNode | undefined
      assert.ok(node?.data.kind, `${template.id}: slot ${id} is not a component`)
      const category = componentKindOf(node.data.kind).category
      for (const tech of slotTechnologies(slot)) {
        const entry = TECHNOLOGIES.find((item) => item.id === tech)
        assert.ok(entry, `${slot}: ${tech} is not in the catalog`)
        if (slot !== "service") assert.equal(componentKindOf(entry.kind).category, category, `${template.id}.${id}: ${tech}`)
      }
    }
    // One back-end language on the recommended canvas.
    const services = Object.entries(template.slots).filter(([, slot]) => slot === "service")
    const languages = new Set(services.map(([id]) => (template.nodes.find((node) => node.id === id) as ComponentNode).data.tech))
    assert.ok(languages.size <= 1, `${template.id} mixes ${[...languages].join(", ")}`)
  }
})

check("stacks: applying one keeps layout, IDs, zones and notes; only technologies, labels and protocols follow", () => {
  for (const template of CANVAS_TEMPLATES) {
    assert.deepEqual(applyStack(template, template.stack), template, `${template.id} recommended`)
    for (const language of STACK_LANGUAGES) {
      for (const cloud of STACK_CLOUDS) {
        const stack: TemplateStack = { cloud, language, web: STACK_WEB[2], mobile: STACK_MOBILE[2], data: "relational" }
        const applied = applyStack(template, stack)
        const strip = (nodes: CanvasTemplate["nodes"]) =>
          nodes.map((node) => (node.type === CANVAS_NODE_TYPE ? { ...node, data: { ...node.data, tech: null, kind: null } } : node))
        assert.deepEqual(strip(applied.nodes), strip(template.nodes))
        for (const node of applied.nodes) {
          if (template.slots[node.id] === "service") assert.equal((node as ComponentNode).data.tech, language)
        }
        assert.deepEqual(applyStack(applied, template.stack), template, "and back")
      }
    }
  }
})

check("stacks: every template in every cloud and store, EN and FR: request labels, short notes, no overlap", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const stack of stacksOf(template)) {
      for (const [locale, messages] of LOCALES) {
        const where = `${locale} ${template.id} ${stack.cloud} ${stack.data}`
        const { nodes, edges } = localizeTemplate(applyStack(template, stack), templateText(messages, template))
        for (const edge of edges) {
          assert.ok(isRequestLabel(edge.data?.label ?? ""), `${where} ${edge.id}: "${edge.data?.label}"`)
          assert.ok((edge.data?.label ?? "").split(" · ").length <= 2, `${where} ${edge.id}: two requests at most`)
          assert.ok(edge.data?.note && edge.data.note.length <= 40, `${where} ${edge.id}: note`)
          assert.ok(edge.data?.protocol, `${where} ${edge.id}: protocol`)
        }
        const touched = { nodes: new Set(nodes.map((node) => node.id)), edges: new Set(edges.map((edge) => edge.id)) }
        const review = reviewDesign(nodes, edges, touched)
        assert.ok(!hasDesignIssues(review.issues), `${where}: ${review.details.join("; ")}`)
        assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(nodes, edges)))), where)
      }
    }
  }
})

check("stacks: texts name no product a stack can replace", () => {
  for (const template of CANVAS_TEMPLATES) {
    const names = new Set(
      Object.entries(template.slots)
        .filter(([, slot]) => slot !== "service" && slot !== "web" && slot !== "mobile")
        .map(([id]) => TECHNOLOGIES.find((item) => item.id === (template.nodes.find((node) => node.id === id) as ComponentNode).data.tech)!.name),
    )
    for (const [locale, messages] of LOCALES) {
      const item = (((messages.editor as MessageTree).templates as MessageTree).items as MessageTree)[template.messageKey]
      const texts = JSON.stringify([item, messageAt(messages, `lessons.${template.messageKey}`), messageAt(messages, `scenarios.${template.messageKey}`)])
      for (const name of [...names, "Redis", "Cassandra", "PostgreSQL", "RabbitMQ", "Memcached", "S3", "SQS", "DynamoDB", "Prometheus", "Clerk"]) {
        const at = texts.search(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`))
        assert.ok(at === -1, `${locale} ${template.id} names ${name}: …${texts.slice(Math.max(0, at - 50), at + 50)}…`)
      }
    }
  }
})

check("stacks: requests and lessons follow the technologies on the canvas", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === "url-shortener")!
  const messageIn = (change: (node: ComponentNode) => string | undefined) => {
    const copy = instantiateTemplate(template)
    const nodes = copy.nodes.map((node) =>
      node.type === CANVAS_NODE_TYPE ? { ...node, data: { ...node.data, tech: change(node as ComponentNode) } } : node,
    )
    const byId = new Map(nodes.map((node) => [node.id, node]))
    const flow = findScenarioFlows(nodes, copy.edges).find((item) => item.scenario?.scenarioId === "createLink")!
    const index = flow.steps.findIndex((step) => step.target.endsWith("-urlStore"))
    const message = messageAt(enMessages, `scenarios.urlShortener.createLink.hops.${index + 1}.message`) as HopMessage
    const prefix = nodes.find((node) => node.id.endsWith("-urlStore"))!.id.replace(/-urlStore$/, "")
    return {
      text: hopMessage(message, flow, flow.steps[index], (id) => byId.get(id)),
      product: lessonTechnologies(template.id, prefix, (id) => byId.get(id)).urlStore,
    }
  }
  const store = (tech: string | undefined) => messageIn((node) => (node.id.endsWith("-urlStore") ? tech : node.data.tech))
  assert.match(store("postgresql").text, /^INSERT INTO links .*\)$/)
  assert.equal(store("postgresql").product, "PostgreSQL")
  assert.match(store("dynamodb").text, /^PutItem/)
  assert.match(store("cosmos-db").text, /^SET links/)
  assert.match(store("cassandra").text, /IF NOT EXISTS$/)
  // Unknown or missing: the template's recommended store.
  assert.match(store("our own store").text, /^PutItem/)
  assert.equal(store("our own store").product, "our own store")
  assert.match(store(undefined).text, /^PutItem/)

  // Every lesson text finds a name for each of its arguments.
  for (const lesson of TEMPLATE_LESSONS) {
    const names = lessonTechnologies(lesson.templateId, "none", () => undefined)
    for (const messages of [enMessages, frMessages]) {
      for (const step of lesson.steps) {
        for (const field of ["title", "body", "keyIdea", "watchOut", "cardTitle"]) {
          const text = messageAt(messages, `lessons.${lesson.messageKey}.steps.${step.id}.${field}`)
          if (typeof text === "string") fillText(text, names)
        }
      }
    }
  }
})

check("stacks: the remembered choice is read only when complete and known", () => {
  const stack = CANVAS_TEMPLATES[0].stack
  assert.deepEqual(parseTemplateStack(JSON.stringify(stack)), stack)
  for (const raw of [null, "", "{", "[]", "null", JSON.stringify({ ...stack, cloud: "ibm" }), JSON.stringify({ cloud: "aws" })]) {
    assert.equal(parseTemplateStack(raw), null, String(raw))
  }
})

check("request labels: requests pass, loose verbs do not", () => {
  for (const label of ["POST /api/links", "GET /{code}", "ReserveRange", "INSERT links", "GET url:{code}", "PutItem links", "OrderPlaced", "message.send", "POST /api/links · GET /{code}", "GET /videos/{id}/seg-42.ts"]) {
    assert.ok(isRequestLabel(label), label)
  }
  for (const label of ["reads", "calls the API", "writes orders", "publishes OrderPlaced", "GET", "lit le fil", "POST /orders · reads"]) {
    assert.ok(!isRequestLabel(label), label)
  }
  assert.ok(!isVagueLabel("replicates", "replication") && !isVagueLabel("uses", "dependency") && !isVagueLabel("", "sync"))
  assert.ok(isVagueLabel("reads", undefined))
})

check("each import gets fresh IDs, zones keep their children, every field is kept", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.nodes.some((node) => node.parentId))
  assert.ok(template)
  const first = instantiateTemplate(template)
  const second = instantiateTemplate(template)
  const firstIds = new Set([...first.nodes, ...first.edges].map((item) => item.id))
  assert.ok([...second.nodes, ...second.edges].every((item) => !firstIds.has(item.id)))
  for (const copy of [first, second]) {
    const ids = new Set(copy.nodes.map((node) => node.id))
    for (const node of copy.nodes) {
      if (node.parentId) assert.ok(ids.has(node.parentId), `${node.id} lost its zone`)
    }
    for (const edge of copy.edges) {
      assert.ok(ids.has(edge.source) && ids.has(edge.target), edge.id)
    }
    assert.deepEqual(copy.edges.map((edge) => edge.data), template.edges.map((edge) => edge.data))
    assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(copy.nodes, copy.edges)))))
  }
})

check("Add to canvas places the template to the right of existing content", () => {
  const existing = CANVAS_TEMPLATES[0].nodes
  for (const template of CANVAS_TEMPLATES) {
    const placed = placeBeside(existing, template)
    const all = withLayoutSizes([...existing, ...instantiateTemplate(template, placed).nodes])
    const { absolute } = readHierarchy(all)
    const existingIds = new Set(existing.map((node) => node.id))
    const right = Math.max(
      ...all
        .filter((node) => existingIds.has(node.id))
        .map((node) => (absolute.get(node.id)?.x ?? 0) + (node.width ?? 0)),
    )
    for (const node of all.filter((item) => !existingIds.has(item.id))) {
      assert.ok((absolute.get(node.id)?.x ?? 0) >= right, `${template.id}/${node.id} not to the right`)
    }
    // Children keep their position inside their zone.
    for (const node of placed.nodes.filter((item) => item.parentId)) {
      assert.deepEqual(node.position, template.nodes.find((item) => item.id === node.id)?.position)
    }
  }
  assert.equal(placeBeside([], CANVAS_TEMPLATES[1]), CANVAS_TEMPLATES[1])
})

check("legacy hex colors load as palette names", () => {
  const nodes = NODE_COLOR_NAMES.flatMap((name) => [
    legacyNode(`${name}-upper`, LEGACY_NODE_FILLS[name]),
    legacyNode(`${name}-lower`, LEGACY_NODE_FILLS[name].toLowerCase()),
  ])
  const loaded = parseCanvasSnapshot({ nodes, edges: [] })
  assert.ok(loaded)
  for (const node of loaded.nodes) {
    assert.equal((node as CanvasNode).data.color, node.id.replace(/-(upper|lower)$/, ""))
  }
})

check("mixed legacy and new colors round-trip to names", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [legacyNode("a", "#10233D"), legacyNode("b", "teal")],
    edges: [],
  })
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.deepEqual(
    loaded.nodes.map((node) => (node as CanvasNode).data.color),
    ["blue", "teal"],
  )
})

check("saving live nodes that hold a legacy hex writes names", () => {
  const live = [legacyNode("live", "#3C1618") as unknown as CanvasNode]
  const saved = toCanvasSnapshot(live, [])
  assert.equal((saved.nodes[0] as CanvasNode).data.color, "red")
})

check("unknown colors are rejected", () => {
  for (const color of ["#123456", "magenta", "", 42, null]) {
    assert.equal(
      parseCanvasSnapshot({ nodes: [legacyNode("x", color as string)], edges: [] }),
      null,
      String(color),
    )
    assert.equal(toNodeColorName(color), null)
  }
  assert.equal(nodeColorOf("#123456"), "neutral")
})

check("spec requests accept legacy and new colors", () => {
  const parsed = specRequestSchema.safeParse({
    roomId: "room-abc123",
    chatHistory: [],
    nodes: [legacyNode("a", "#0F2E18"), legacyNode("b", "purple")],
    edges: [],
  })
  assert.ok(parsed.success)
  assert.deepEqual(
    (parsed.data.nodes as CanvasNode[]).map((node) => node.data.color),
    ["green", "purple"],
  )
})

check("sketch strokes are stable per node", () => {
  const first = sketchShapePaths("node-1", "cylinder", 140, 100)
  const second = sketchShapePaths("node-1", "cylinder", 140, 100.2)
  const other = sketchShapePaths("node-2", "cylinder", 140, 100)
  assert.deepEqual(first, second)
  assert.notDeepEqual(first, other)
})

function componentNode(
  id: string,
  data: Record<string, unknown>,
): Record<string, unknown> {
  return { ...legacyNode(id, "orange"), data: { label: "", color: "orange", shape: "cylinder", ...data } }
}

check("component fields round-trip; plain nodes save unchanged", () => {
  const input = {
    nodes: [
      componentNode("cache", { kind: "cache", tech: "redis" }),
      componentNode("orders", { label: "Orders", kind: "message-queue", shape: "queue", description: "topic: orders" }),
      componentNode("custom", { kind: "service", tech: "Elixir / Phoenix" }),
      legacyNode("plain", "blue"),
    ],
    edges: [],
  }
  const loaded = parseCanvasSnapshot(input)
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.deepEqual(loaded.nodes[0].data, { label: "", color: "orange", shape: "cylinder", kind: "cache", tech: "redis" })
  assert.equal((loaded.nodes[1] as CanvasNode).data.description, "topic: orders")
  assert.equal((loaded.nodes[2] as CanvasNode).data.tech, "Elixir / Phoenix")
  assert.deepEqual(Object.keys(loaded.nodes[3].data).sort(), ["color", "label", "shape"])
})

check("empty component texts are dropped, invalid ones rejected", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [componentNode("a", { kind: "cache", tech: "  ", description: "" })],
    edges: [],
  })
  assert.ok(loaded)
  assert.deepEqual(Object.keys(loaded.nodes[0].data).sort(), ["color", "kind", "label", "shape"])
  for (const data of [
    { kind: "mainframe" },
    { kind: 3 },
    { tech: 42 },
    { tech: "x".repeat(41) },
    { description: "x".repeat(81) },
  ]) {
    assert.equal(parseCanvasSnapshot({ nodes: [componentNode("x", data)], edges: [] }), null, JSON.stringify(data))
  }
})

check("saving live nodes cuts over-long texts and drops unknown kinds", () => {
  const live = [
    componentNode("a", { kind: "mainframe", tech: "t".repeat(60), description: "d".repeat(100) }) as unknown as CanvasNode,
  ]
  const saved = toCanvasSnapshot(live, [])
  assert.equal((saved.nodes[0] as CanvasNode).data.kind, undefined)
  assert.equal((saved.nodes[0] as CanvasNode).data.tech?.length, 40)
  assert.equal((saved.nodes[0] as CanvasNode).data.description?.length, 80)
  assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(saved))))
})

check("spec requests keep component fields", () => {
  const parsed = specRequestSchema.safeParse({
    roomId: "room-abc123",
    chatHistory: [],
    nodes: [componentNode("cache", { kind: "cache", tech: "redis", description: "TTL 10 s" })],
    edges: [],
  })
  assert.ok(parsed.success)
  const node = (parsed.data.nodes as CanvasNode[])[0]
  assert.equal(node.data.kind, "cache")
  assert.equal(node.data.tech, "redis")
})

check("the spec prompt names components by kind and technology", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      componentNode("cache", { label: "Sessions", kind: "cache", tech: "redis", description: "TTL 10 s" }),
      componentNode("lb", { kind: "load-balancer", shape: "hexagon" }),
      legacyNode("plain", "blue"),
    ],
    edges: [],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, [])
  assert.match(text, /"Sessions": kind: Cache; tech: Redis; detail: TTL 10 s/)
  assert.match(text, /"Load balancer" \(unnamed, id "lb"\): kind: Load balancer/)
  assert.match(text, /"plain": plain rectangle, likely component\/client/)
})

check("catalogs are consistent with the messages", () => {
  assert.deepEqual(
    COMPONENT_CATALOG.map((kind) => kind.id).sort(),
    [...COMPONENT_KINDS].sort(),
  )
  const enKinds: Record<string, string> = enMessages.canvas.components.kinds
  const frKinds: Record<string, string> = frMessages.canvas.components.kinds
  for (const kind of COMPONENT_CATALOG) {
    // The search knows each kind by its English and French names, and the
    // AI prompts use the English one (the first keyword).
    assert.equal(kind.keywords[0], enKinds[kind.id], kind.id)
    assert.ok(kind.keywords.includes(frKinds[kind.id]), `${kind.id} French name`)
  }
  const ids = new Set<string>()
  for (const tech of TECHNOLOGIES) {
    assert.ok(!ids.has(tech.id), `duplicate ${tech.id}`)
    ids.add(tech.id)
    assert.ok(componentKindOf(tech.kind), tech.id)
    assert.ok(tech.id.length <= 40 && tech.name.length <= 40, tech.id)
  }
})

check("only CC0 logos are used", () => {
  for (const tech of TECHNOLOGIES) {
    const license = tech.logo?.license
    assert.ok(!license || license.type === "CC0-1.0", `${tech.id}: ${license?.type}`)
  }
})

check("every component kind has its illustrated icon (spec 48)", () => {
  for (const kind of COMPONENT_CATALOG) {
    assert.ok(KIND_ICON_DRAWINGS[kind.id], `${kind.id}: no icon`)
  }
  assert.equal(Object.keys(KIND_ICON_DRAWINGS).length, COMPONENT_CATALOG.length)
})

check("technology icons come from an allowed source (spec 48)", () => {
  for (const [id, icon] of Object.entries(TECH_ICONS)) {
    const tech = findTechnology(id)
    assert.ok(tech, `${id}: icon of no technology`)
    assert.ok(icon.source in TECH_ICON_SOURCES, `${id}: source ${icon.source}`)
    // A cloud service shows its vendor's official icon; anything else a CC0 logo.
    assert.equal(icon.source, tech.provider ?? "svg-logos", id)
  }
  for (const tech of TECHNOLOGIES) {
    if (tech.provider) assert.ok(TECH_ICONS[tech.id], `${tech.id}: cloud service without its icon`)
  }
  assert.ok(readFileSync("THIRD_PARTY_NOTICES.md", "utf8").includes("Azure Public Service Icons"))
})

check("technology icons are safe and their IDs unique (spec 48)", () => {
  const seen = new Map<string, string>()
  for (const [id, icon] of Object.entries(TECH_ICONS)) {
    assert.ok(!/<script|<foreignObject|<image|<style|\son[a-z]+=|class=|href="(?!#)|url\((?!#)/i.test(icon.body), `${id}: unsafe or unscoped markup`)
    assert.match(icon.viewBox, /^[\d.\s-]+$/, id)
    const own = new Set<string>()
    for (const [, svgId] of icon.body.matchAll(/\sid="([^"]+)"/g)) {
      assert.ok(svgId.startsWith(`ti-${id}-`), `${id}: id ${svgId} not prefixed`)
      assert.ok(!seen.has(svgId), `${svgId} in ${id} and ${seen.get(svgId)}`)
      seen.set(svgId, id)
      own.add(svgId)
    }
    for (const [, ref] of icon.body.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) {
      assert.ok(own.has(ref), `${id}: reference to ${ref} outside the icon`)
    }
  }
})

check("logo badges read on the dark theme (spec 48)", () => {
  const css = readFileSync("app/globals.css", "utf8")
  const dark = css.slice(css.indexOf(".dark {"))
  const badge = dark.match(/--logo-badge:\s*(#[0-9a-f]{6})/i)?.[1]
  assert.ok(badge, "--logo-badge in the dark theme")
  assert.ok(contrastRatio(badge, "#2a2e34") >= 3, "the badge stands out from the dark node fill")
  const badged = Object.entries(TECH_ICONS).filter(([, icon]) => icon.badge)
  assert.ok(badged.length > 0)
  for (const [id, icon] of badged) {
    const colors = [...icon.body.matchAll(/(?:fill|stop-color)="(#[0-9a-f]{6})"/gi)].map((m) => m[1])
    // A logo without any color is black.
    if (colors.length === 0) colors.push("#000000")
    assert.ok(colors.some((color) => contrastRatio(color, badge) >= 3), `${id}: no color reads on the badge`)
  }
})

check("cloud services are searchable by provider and name (spec 48)", () => {
  const ids = (query: string) => searchLibrary(query).map((item) => item.id)
  for (const provider of CLOUD_PROVIDERS) {
    const services = TECHNOLOGIES.filter((tech) => tech.provider === provider)
    assert.ok(services.length >= 10, provider)
    const query = { aws: "aws", azure: "azure", gcp: "gcp" }[provider]
    for (const tech of services) assert.ok(ids(query).includes(`tech:${tech.id}`), `${query}: ${tech.id}`)
  }
  assert.ok(ids("google cloud").includes("tech:gke"))
  assert.equal(ids("cosmos")[0], "tech:cosmos-db")
  assert.equal(ids("gke")[0], "tech:gke")
  assert.equal(ids("fargate")[0], "tech:ecs-fargate")
  for (const tech of TECHNOLOGIES) assert.ok(componentKindOf(tech.kind), tech.id)
})

check("library search finds English, French and technology names", () => {
  const first = (query: string) => searchLibrary(query)[0]?.id
  assert.equal(first("lb"), "kind:load-balancer")
  assert.equal(first("redis"), "tech:redis")
  assert.equal(first("file d'attente"), "kind:message-queue")
  assert.equal(first("File d’attente"), "kind:message-queue")
  assert.equal(first("entrepot"), "kind:data-warehouse")
  assert.equal(first("message queue"), "kind:message-queue")
  assert.equal(first("postgres"), "tech:postgresql")
  assert.equal(first("k8s"), "tech:kubernetes")
  assert.ok(searchLibrary("cache").some((item) => item.id === "tech:redis") === false)
  assert.deepEqual(searchLibrary("   "), [])
  assert.deepEqual(searchLibrary("zzzz"), [])
})

check("dropping a technology creates its kind with tech set", () => {
  const placement = parseComponentPlacement(JSON.stringify({ kind: "cache", tech: "redis" }))
  assert.deepEqual(placement, { kind: "cache", tech: "redis" })
  const node = createComponentNode(placement!, { x: 100, y: 100 })
  assert.equal(node.data.shape, "cylinder")
  assert.equal(node.data.color, "orange")
  assert.equal(node.data.tech, "redis")
  assert.equal(node.data.display, "icon")
  assert.equal(node.position.x + (node.width ?? 0) / 2, 100)
  assert.ok(parseCanvasSnapshot({ nodes: [node], edges: [] }))
  assert.equal(parseComponentPlacement(JSON.stringify({ kind: "nope" })), null)
  assert.equal(parseComponentPlacement(JSON.stringify({ kind: "cache", tech: "nope" })), null)
  assert.equal(findTechnology("Node.js")?.id, "nodejs")
  assert.equal(findTechnology("postgresql")?.kind, "sql-database")
})

check("queue sketch shape draws a body and a rim", () => {
  const paths = sketchShapePaths("queue-1", "queue", 180, 80)
  assert.ok(paths.fill.length > 0 && paths.stroke.length > 0)
})

// ---------------------------------------------------------------------------
// Edge semantics (spec 38)

function edgeRecord(id: string, data?: Record<string, unknown>): Record<string, unknown> {
  return {
    id,
    type: CANVAS_EDGE_TYPE,
    source: "a",
    target: "b",
    sourceHandle: "right",
    targetHandle: "left",
    ...(data !== undefined && { data }),
  }
}

const twoNodes = [legacyNode("a", "blue"), legacyNode("b", "orange")]

check("edge fields round-trip; label-only edges save unchanged", () => {
  const loaded = parseCanvasSnapshot({
    nodes: twoNodes,
    edges: [
      edgeRecord("full", {
        label: "charge card",
        flow: "sync",
        protocol: "grpc",
        routing: "curved",
        stroke: "dotted",
        arrowheads: { start: "arrow", end: "triangle" },
        note: "≈ 12 ms",
      }),
      edgeRecord("free", { label: "", flow: "stream", protocol: "NATS JetStream" }),
      edgeRecord("plain", { label: "reads" }),
      edgeRecord("legacy"),
    ],
  })
  assert.ok(loaded)
  const saved = JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges)))
  assert.deepEqual(parseCanvasSnapshot(saved), loaded)
  assert.deepEqual(loaded.edges[0].data, {
    label: "charge card",
    flow: "sync",
    protocol: "grpc",
    routing: "curved",
    stroke: "dotted",
    arrowheads: { start: "arrow", end: "triangle" },
    note: "≈ 12 ms",
  })
  assert.equal(loaded.edges[1].data?.protocol, "NATS JetStream")
  assert.deepEqual(saved.edges[2].data, { label: "reads" })
  assert.deepEqual(saved.edges[3].data, { label: "" })
})

check("invalid edge fields are rejected, empty texts dropped", () => {
  const loaded = parseCanvasSnapshot({
    nodes: twoNodes,
    edges: [edgeRecord("e", { label: "x", protocol: "  ", note: "" })],
  })
  assert.ok(loaded)
  assert.deepEqual(loaded.edges[0].data, { label: "x" })
  for (const data of [
    { flow: "rpc" },
    { routing: "zigzag" },
    { stroke: "wavy" },
    { arrowheads: { start: "arrow" } },
    { arrowheads: { start: "arrow", end: "star" } },
    { arrowheads: "arrow" },
    { protocol: 7 },
    { protocol: "p".repeat(25) },
    { note: "n".repeat(41) },
  ]) {
    assert.equal(
      parseCanvasSnapshot({ nodes: twoNodes, edges: [edgeRecord("e", { label: "", ...data })] }),
      null,
      JSON.stringify(data),
    )
  }
})

check("saving live edges cuts long texts and drops unknown values", () => {
  const live = [
    edgeRecord("e", {
      label: "x",
      flow: "rpc",
      routing: "zigzag",
      protocol: "p".repeat(40),
      note: "n".repeat(50),
      arrowheads: { start: "star", end: "arrow" },
    }) as unknown as CanvasEdge,
  ]
  const saved = toCanvasSnapshot([], live)
  assert.deepEqual(saved.edges[0].data, {
    label: "x",
    protocol: "p".repeat(24),
    note: "n".repeat(40),
  })
})

check("edge style follows the flow unless set", () => {
  assert.equal(edgeRoutingOf(undefined), "elbow")
  assert.equal(edgeStrokeOf(undefined), "solid")
  assert.deepEqual(edgeArrowheadsOf(undefined), { start: "none", end: "arrow" })
  assert.equal(edgeStrokeOf({ flow: "sync" }), "solid")
  assert.equal(edgeStrokeOf({ flow: "async" }), "dashed")
  assert.equal(edgeStrokeOf({ flow: "stream" }), "dashed")
  assert.equal(edgeStrokeOf({ flow: "replication" }), "dotted")
  assert.equal(edgeStrokeOf({ flow: "dependency" }), "dotted")
  assert.deepEqual(edgeArrowheadsOf({ flow: "replication" }), { start: "arrow", end: "arrow" })
  assert.deepEqual(edgeArrowheadsOf({ flow: "dependency" }), { start: "none", end: "arrow" })
  assert.equal(edgeStrokeOf({ flow: "async", stroke: "solid" }), "solid")
  assert.deepEqual(
    edgeArrowheadsOf({ flow: "replication", arrowheads: { start: "none", end: "dot" } }),
    { start: "none", end: "dot" },
  )
  assert.equal(isEdgeAnimated({ flow: "stream" }), true)
  assert.equal(isEdgeAnimated({ flow: "stream", stroke: "solid" }), false)
  assert.equal(isEdgeAnimated({ flow: "async" }), false)
  assert.equal(isEdgeAnimated({ flow: "dependency" }), false)
})

check("protocol presets resolve by ID, name and alias", () => {
  assert.equal(EDGE_PROTOCOLS.length, 18)
  assert.equal(new Set(EDGE_PROTOCOLS.map((preset) => preset.id)).size, 18)
  assert.equal(findEdgeProtocol("HTTP/2")?.id, "http2")
  assert.equal(findEdgeProtocol("grpc")?.name, "gRPC")
  assert.equal(findEdgeProtocol("Redis protocol")?.id, "redis")
  assert.equal(findEdgeProtocol("s3 api")?.id, "s3")
  assert.equal(findEdgeProtocol("Kafka")?.defaultFlow, "stream")
  assert.equal(findEdgeProtocol("AMQP")?.defaultFlow, "async")
  assert.equal(findEdgeProtocol("SQL")?.defaultFlow, "sync")
  assert.equal(storedEdgeProtocol("WebSocket"), "websocket")
  assert.equal(storedEdgeProtocol("NATS"), "NATS")
  assert.equal(edgeProtocolName("grpc"), "gRPC")
  assert.equal(edgeProtocolName("NATS"), "NATS")
  for (const preset of EDGE_PROTOCOLS) {
    assert.ok(preset.name.length <= 24, preset.id)
  }
})

check("new edges copy the last used style and start async from queues", () => {
  const connection = { source: "a", target: "b", sourceHandle: "right", targetHandle: "left" }
  assert.deepEqual(createCanvasEdge(connection).data, { label: "" })
  const styled = createCanvasEdge(connection, {
    style: { routing: "straight", stroke: "dashed", arrowheads: { start: "dot", end: "triangle" } },
  })
  assert.deepEqual(styled.data, {
    label: "",
    routing: "straight",
    stroke: "dashed",
    arrowheads: { start: "dot", end: "triangle" },
  })
  for (const kind of ["message-queue", "event-stream", "pubsub-topic"] as const) {
    assert.equal(createCanvasEdge(connection, { sourceKind: kind }).data?.flow, "async", kind)
  }
  assert.equal(createCanvasEdge(connection, { sourceKind: "service" }).data?.flow, undefined)
})

check("the spec prompt describes connections", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      componentNode("a", { label: "API", kind: "service" }),
      componentNode("b", { label: "Payments", kind: "payment-provider" }),
    ],
    edges: [
      edgeRecord("rich", {
        label: "charge card",
        flow: "sync",
        protocol: "grpc",
        note: "≈ 12 ms",
        arrowheads: { start: "arrow", end: "arrow" },
      }),
      edgeRecord("old", { label: "HTTPS" }),
    ],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, loaded.edges)
  assert.match(text, /"API" → "Payments" \(sync; two-way; gRPC; charge card; note: ≈ 12 ms\)/)
  assert.match(text, /"API" → "Payments" \(HTTPS\)/)
})

check("sketched edges are stable for every routing path", () => {
  for (const d of ["M0 0 L100 0 L100 80", "M0,0 C50,0 50,80 100,80", "M 0,0L 100,80"]) {
    assert.equal(sketchEdgePath("edge-1", d), sketchEdgePath("edge-1", d))
    assert.ok(sketchEdgePath("edge-1", d).length > 0)
  }
})

// ---------------------------------------------------------------------------
// Properties panel (spec 39)

check("text size, lock and layer round-trip; defaults are not written", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      { ...legacyNode("big", "blue"), zIndex: 3, data: { label: "Big", color: "blue", shape: "rectangle", textSize: "l", locked: true } },
      { ...legacyNode("defaults", "blue"), zIndex: 0, data: { label: "D", color: "blue", shape: "rectangle", textSize: "m", locked: false } },
      { ...legacyNode("below", "teal"), zIndex: -2 },
    ],
    edges: [],
  })
  assert.ok(loaded)
  const again = parseCanvasSnapshot(
    JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))),
  )
  assert.deepEqual(again, loaded)
  assert.equal(loaded.nodes[0].zIndex, 3)
  assert.deepEqual(loaded.nodes[0].data, { label: "Big", color: "blue", shape: "rectangle", textSize: "l", locked: true })
  assert.equal("zIndex" in loaded.nodes[1], false)
  assert.deepEqual(Object.keys(loaded.nodes[1].data).sort(), ["color", "label", "shape"])
  assert.equal(loaded.nodes[2].zIndex, -2)
})

check("invalid text sizes, locks and layers are rejected", () => {
  const withData = (data: Record<string, unknown>) =>
    parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), data: { label: "x", color: "blue", shape: "rectangle", ...data } }], edges: [] })
  assert.equal(withData({ textSize: "xl" }), null)
  assert.equal(withData({ textSize: 2 }), null)
  assert.equal(withData({ locked: "yes" }), null)
  for (const zIndex of [1.5, "2", Number.NaN]) {
    assert.equal(parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), zIndex }], edges: [] }), null)
  }
})

check("saving live nodes drops React Flow lock flags and unknown values", () => {
  const live = {
    ...(legacyNode("x", "blue") as CanvasNode),
    draggable: false,
    deletable: false,
    data: { label: "x", color: "blue", shape: "rectangle", textSize: "huge", locked: true },
  } as unknown as CanvasNode
  const [saved] = toCanvasSnapshot([live], []).nodes
  assert.equal("draggable" in saved, false)
  assert.equal("deletable" in saved, false)
  assert.deepEqual(saved.data, { label: "x", color: "blue", shape: "rectangle", locked: true })
})

function nodeOf(id: string, data: Partial<CanvasNode["data"]> = {}, extra: Partial<CanvasNode> = {}): CanvasNode {
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: 10, y: 20 },
    width: 160,
    height: 80,
    data: { label: id, color: "neutral", shape: "rectangle", ...data },
    ...extra,
  }
}

check("changing the kind takes its shape and default color, keeps custom ones", () => {
  const plain = nodeOf("p").data
  assert.deepEqual(withNodeKind(plain, "cache"), { ...plain, kind: "cache", shape: "cylinder", color: "orange" })
  const custom = { ...plain, color: "teal" as const }
  assert.equal(withNodeKind(custom, "cache").color, "teal")
  const cache = withNodeKind(plain, "cache")
  // The previous kind's default color follows the kind; a foreign catalog tech is dropped.
  const queue = withNodeKind({ ...cache, tech: "redis" }, "message-queue")
  assert.equal(queue.color, "pink")
  assert.equal(queue.shape, "queue")
  assert.equal("tech" in queue, false)
  assert.equal(withNodeKind({ ...cache, tech: "My cache" }, "nosql-database").tech, "My cache")
  const cleared = withNodeKind({ ...cache, tech: "redis" }, null)
  assert.equal("kind" in cleared, false)
  assert.equal(cleared.shape, "cylinder")
})

check("technology: catalog names become IDs, free text stays, empty clears", () => {
  const plain = nodeOf("p").data
  const redis = withNodeTech(plain, "Redis")
  assert.equal(redis.tech, "redis")
  assert.equal(redis.kind, "cache")
  assert.equal(withNodeTech({ ...plain, kind: "service" }, "postgresql").kind, "service")
  assert.equal(withNodeTech(plain, "  Elixir   Phoenix ").tech, "Elixir Phoenix")
  assert.equal(withNodeTech(plain, "x".repeat(60)).tech?.length, 40)
  assert.equal("tech" in withNodeTech(redis, "  "), false)
  assert.equal(withNodeDescription(plain, " TTL  10 s ").description, "TTL 10 s")
  assert.equal("description" in withNodeDescription({ ...plain, description: "x" }, ""), false)
})

check("text size and lock store only non-default values", () => {
  const plain = nodeOf("p").data
  assert.equal(withNodeTextSize(plain, "s").textSize, "s")
  assert.equal("textSize" in withNodeTextSize({ ...plain, textSize: "l" }, "m"), false)
  assert.equal(withNodeLocked(plain, true).locked, true)
  assert.equal("locked" in withNodeLocked({ ...plain, locked: true }, false), false)
  assert.deepEqual(
    editableNodes([nodeOf("a"), nodeOf("b", { locked: true })]).map((node) => node.id),
    ["a"],
  )
})

check("protocol presets set the usual flow only when there is none", () => {
  const kafka = withEdgeProtocol({ label: "" }, "Kafka")
  assert.deepEqual(kafka, { label: "", protocol: "kafka", flow: "stream" })
  assert.equal(withEdgeProtocol({ label: "", flow: "sync" }, "kafka").flow, "sync")
  assert.deepEqual(withEdgeProtocol({ label: "" }, "Thrift"), { label: "", protocol: "Thrift" })
  assert.equal("protocol" in withEdgeProtocol(kafka, ""), false)
  assert.equal(withEdgeNote({ label: "" }, " ≈ 12 ms ").note, "≈ 12 ms")
  assert.equal("note" in withEdgeNote({ label: "", note: "x" }, " "), false)
})

check("layers bring the chosen nodes above or below the rest, in order", () => {
  const nodes = [nodeOf("a", {}, { zIndex: 2 }), nodeOf("b"), nodeOf("c", {}, { zIndex: 5 }), nodeOf("d", {}, { zIndex: -1 })]
  const front = restackLayers(nodes, new Set(["d", "a"]), "front")
  assert.deepEqual([...front], [["d", 6], ["a", 7]])
  const back = restackLayers(nodes, new Set(["c", "b"]), "back")
  assert.deepEqual([...back], [["b", -3], ["c", -2]])
})

check("duplicate copies nodes, unlocked and offset, with the edges between them", () => {
  const a = nodeOf("a", { locked: true, kind: "cache" }, { zIndex: 4 })
  const b = nodeOf("b")
  const edges: CanvasEdge[] = [
    { id: "ab", type: CANVAS_EDGE_TYPE, source: "a", target: "b", sourceHandle: "right", targetHandle: "left", data: { label: "reads", flow: "sync" } },
    { id: "ac", type: CANVAS_EDGE_TYPE, source: "a", target: "c", data: { label: "" } },
  ]
  const copies = duplicateItems([a, b], edges)
  assert.equal(copies.nodes.length, 2)
  const [copyA, copyB] = copies.nodes
  assert.notEqual(copyA.id, "a")
  assert.deepEqual(copyA.position, { x: 10 + DUPLICATE_OFFSET, y: 20 + DUPLICATE_OFFSET })
  assert.equal(copyA.zIndex, 4)
  assert.equal(copyA.selected, true)
  assert.deepEqual(copyA.data, { label: "a", color: "neutral", shape: "rectangle", kind: "cache" })
  assert.equal(copies.edges.length, 1)
  assert.equal(copies.edges[0].source, copyA.id)
  assert.equal(copies.edges[0].target, copyB.id)
  assert.deepEqual(copies.edges[0].data, { label: "reads", flow: "sync" })
  assert.notEqual(copies.edges[0].data, edges[0].data)
})

check("swapping direction swaps ends and handles; shared values", () => {
  assert.deepEqual(
    reversedEdge({ source: "a", target: "b", sourceHandle: "right", targetHandle: null }),
    { source: "b", target: "a", sourceHandle: null, targetHandle: "right" },
  )
  assert.equal(sharedValue([1, 1, 1], (value) => value), 1)
  assert.equal(sharedValue([1, 2], (value) => value), undefined)
  assert.equal(sharedValue([], (value) => value), undefined)
})

check("brand logo colors read on every node fill of both themes", () => {
  const css = readFileSync("app/globals.css", "utf8")
  const fills = [...css.matchAll(/--node-[a-z]+-fill:\s*(#[0-9a-f]{6})/gi)].map((match) => match[1])
  assert.equal(fills.length, NODE_COLOR_NAMES.length * 2, "light and dark fills")
  const light = fills.slice(0, NODE_COLOR_NAMES.length)
  const dark = fills.slice(NODE_COLOR_NAMES.length)
  for (const tech of TECHNOLOGIES) {
    if (!tech.logo) continue
    const colors = logoColors(tech.logo.hex)
    for (const fill of light) {
      assert.ok(contrastRatio(colors.light, fill) >= LOGO_MIN_CONTRAST, `${tech.id} light on ${fill}`)
    }
    for (const fill of dark) {
      assert.ok(contrastRatio(colors.dark, fill) >= LOGO_MIN_CONTRAST, `${tech.id} dark on ${fill}`)
    }
  }
  // A brand color that already reads is kept as it is; a black logo turns
  // near-white (not gray) in the dark theme.
  assert.equal(logoColors("DC382D").light, "#dc382d")
  assert.equal(logoColors("000000").light, "#000000")
  assert.ok(contrastRatio(logoColors("000000").dark, "#ffffff") < 1.3)
})

check("icon display round-trips and is written only when set", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      { ...legacyNode("icon", "orange"), data: { label: "", color: "orange", shape: "cylinder", kind: "cache", tech: "redis", display: "icon" } },
      { ...legacyNode("shape", "orange"), data: { label: "", color: "orange", shape: "cylinder", kind: "cache", display: "shape" } },
    ],
    edges: [],
  })
  assert.ok(loaded)
  assert.equal((loaded.nodes[0] as CanvasNode).data.display, "icon")
  assert.equal("display" in loaded.nodes[1].data, false)
  const again = parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))))
  assert.deepEqual(again, loaded)
  assert.equal(
    parseCanvasSnapshot({ nodes: [{ ...legacyNode("x", "blue"), data: { label: "x", color: "blue", shape: "rectangle", display: "logo" } }], edges: [] }),
    null,
  )
})

check("only components show as an icon; switching resizes around the center", () => {
  const cache = { label: "", color: "orange" as const, shape: "cylinder" as const, kind: "cache" as const }
  const plain = { label: "p", color: "neutral" as const, shape: "rectangle" as const }
  assert.deepEqual(withNodeDisplay(cache, "icon"), { ...cache, display: "icon" })
  assert.equal(withNodeDisplay(plain, "icon"), plain)
  assert.deepEqual(withNodeDisplay({ ...cache, display: "icon" }, "shape"), cache)
  assert.equal("display" in withNodeKind({ ...cache, display: "icon" }, null), false)
  assert.equal(nodeDisplayOf({ display: "icon" }, true), "icon")
  assert.equal(nodeDisplayOf({ display: "icon" }, false), "shape")

  const size = componentKindOf("cache").size
  const node = { position: { x: 100, y: 100 }, width: size.width, height: size.height, data: cache }
  const toIcon = displayBox(node, "icon")
  assert.equal(toIcon.width, ICON_NODE_SIZE.width)
  assert.equal(toIcon.height, ICON_NODE_SIZE.height)
  assert.equal(toIcon.position.x + ICON_NODE_SIZE.width / 2, 100 + size.width / 2)
  assert.equal(toIcon.position.y + ICON_NODE_SIZE.height / 2, 100 + size.height / 2)
  const back = displayBox({ ...node, ...toIcon }, "shape")
  assert.deepEqual(back, { position: { x: 100, y: 100 }, width: size.width, height: size.height })

  assert.equal(iconTileSize(ICON_NODE_SIZE.width, ICON_NODE_SIZE.height), 72)
  assert.equal(iconTileSize(40, 40), 32)
  assert.equal(iconTileSize(400, 400), 112)
})

check("reattaching an end keeps the connection, refuses self and no-op drops", () => {
  const edge: CanvasEdge = {
    id: "e1",
    type: CANVAS_EDGE_TYPE,
    source: "a",
    target: "b",
    sourceHandle: "right",
    targetHandle: "left",
    data: { label: "charge card", flow: "sync", protocol: "grpc", routing: "curved", arrowheads: { start: "dot", end: "arrow" }, note: "≈ 12 ms" },
  }
  const moved = reconnectedEdge(edge, { source: "a", target: "c", sourceHandle: "right", targetHandle: "top" })
  assert.ok(moved)
  assert.equal(moved.id, "e1")
  assert.deepEqual(moved.data, edge.data)
  assert.deepEqual(
    { source: moved.source, target: moved.target, sourceHandle: moved.sourceHandle, targetHandle: moved.targetHandle },
    { source: "a", target: "c", sourceHandle: "right", targetHandle: "top" },
  )
  const otherSide = reconnectedEdge(edge, { source: "a", target: "b", sourceHandle: "bottom", targetHandle: "left" })
  assert.equal(otherSide?.sourceHandle, "bottom")
  assert.equal(reconnectedEdge(edge, { source: "a", target: "a", sourceHandle: "right", targetHandle: "top" }), null)
  assert.equal(reconnectedEdge(edge, { source: "a", target: "b", sourceHandle: "right", targetHandle: "left" }), null)
  // The moved edge still saves and loads like any other.
  const loaded = parseCanvasSnapshot(
    JSON.parse(
      JSON.stringify(
        toCanvasSnapshot([legacyNode("a", "blue") as CanvasNode, legacyNode("c", "teal") as CanvasNode], [moved]),
      ),
    ),
  )
  assert.equal(loaded?.edges[0].target, "c")
})

// ---------------------------------------------------------------------------
// Spec 40: zones, notes and free text

type AnyNode = Parameters<typeof toCanvasSnapshot>[0][number]

function zoneRecord(id: string, x: number, y: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: "canvasZone",
    position: { x, y },
    width: 400,
    height: 300,
    data: { label: id, zoneKind: "vpc", color: "blue" },
    ...extra,
  }
}

function childRecord(id: string, parentId: string | undefined, x: number, y: number) {
  return { ...legacyNode(id, "blue"), position: { x, y }, ...(parentId && { parentId }) }
}

/** Absolute top-left of every node, from a node list. */
function absoluteOf(nodes: readonly AnyNode[]) {
  const { absolute } = readHierarchy(nodes)
  return Object.fromEntries([...absolute].map(([id, point]) => [id, point]))
}

check("zones, notes and free text round-trip, parents first", () => {
  const input = {
    nodes: [
      childRecord("api", "subnet", 40, 60),
      { id: "title", type: "canvasText", position: { x: 0, y: -80 }, width: 320, data: { text: "Checkout flow — v2" } },
      zoneRecord("subnet", 20, 40, { parentId: "vpc", data: { label: "", zoneKind: "subnet-private", color: "teal" } }),
      { id: "why", type: "canvasNote", position: { x: 10, y: 10 }, width: 200, parentId: "vpc", data: { text: "Postgres over Mongo:\nwe need joins", tone: "decision" } },
      zoneRecord("vpc", 0, 0, { zIndex: -2 }),
    ],
    edges: [],
  }
  const loaded = parseCanvasSnapshot(input)
  assert.ok(loaded)
  const order = loaded.nodes.map((node) => node.id)
  assert.ok(order.indexOf("vpc") < order.indexOf("subnet"))
  assert.ok(order.indexOf("subnet") < order.indexOf("api"))
  assert.ok(order.indexOf("vpc") < order.indexOf("why"))
  const again = parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot(loaded.nodes, loaded.edges))))
  assert.deepEqual(again, loaded)
  const byId = new Map(loaded.nodes.map((node) => [node.id, node]))
  assert.equal(byId.get("api")?.parentId, "subnet")
  assert.equal(byId.get("vpc")?.zIndex, -2)
  assert.deepEqual(byId.get("why")?.data, { text: "Postgres over Mongo:\nwe need joins", tone: "decision" })
  assert.deepEqual(byId.get("subnet")?.data, { label: "", zoneKind: "subnet-private", color: "teal" })
  assert.deepEqual(absoluteOf(loaded.nodes).api, { x: 60, y: 100 })
})

check("invalid zones, notes, text and parents are rejected", () => {
  const ok = (nodes: unknown[]) => parseCanvasSnapshot({ nodes, edges: [] }) !== null
  assert.ok(ok([zoneRecord("z", 0, 0), childRecord("a", "z", 0, 0)]))
  // A parent that is missing, or not a zone.
  assert.ok(!ok([childRecord("a", "ghost", 0, 0)]))
  assert.ok(!ok([childRecord("b", undefined, 0, 0), childRecord("a", "b", 0, 0)]))
  // A loop of parents, and a zone inside itself.
  assert.ok(!ok([zoneRecord("x", 0, 0, { parentId: "y" }), zoneRecord("y", 0, 0, { parentId: "x" })]))
  assert.ok(!ok([zoneRecord("x", 0, 0, { parentId: "x" })]))
  // Three levels of zones are fine (and a component in the third); four are not.
  const three = [zoneRecord("z1", 0, 0), zoneRecord("z2", 0, 0, { parentId: "z1" }), zoneRecord("z3", 0, 0, { parentId: "z2" })]
  assert.ok(ok([...three, childRecord("a", "z3", 0, 0)]))
  assert.ok(!ok([...three, zoneRecord("z4", 0, 0, { parentId: "z3" })]))
  // Bad data per type.
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "", zoneKind: "datacenter", color: "blue" } })]))
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "", zoneKind: "vpc", color: "#10233D" } })]))
  assert.ok(!ok([zoneRecord("z", 0, 0, { data: { label: "x".repeat(61), zoneKind: "vpc", color: "blue" } })]))
  assert.ok(!ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "x".repeat(501), tone: "info" } }]))
  assert.ok(!ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "", tone: "warning" } }]))
  assert.ok(!ok([{ id: "t", type: "canvasText", position: { x: 0, y: 0 }, data: { text: 3 } }]))
  assert.ok(!ok([{ ...childRecord("a", undefined, 0, 0), parentId: "" }]))
  assert.ok(ok([{ id: "n", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "x".repeat(500), tone: "risk" } }]))
})

check("saving repairs parent links the parser would refuse, keeping positions", () => {
  // Live data after a concurrent delete or a bad write: a missing parent, a
  // component as parent, a fourth level of zones.
  const live = [
    zoneRecord("z1", 100, 100),
    zoneRecord("z2", 10, 10, { parentId: "z1" }),
    zoneRecord("z3", 10, 10, { parentId: "z2" }),
    zoneRecord("z4", 10, 10, { parentId: "z3" }),
    childRecord("plain", undefined, 500, 500),
    childRecord("under-plain", "plain", 5, 5),
    childRecord("orphan", "deleted-zone", 7, 7),
  ] as unknown as AnyNode[]
  const saved = toCanvasSnapshot(live, [])
  const loaded = parseCanvasSnapshot(JSON.parse(JSON.stringify(saved)))
  assert.ok(loaded)
  const byId = new Map(loaded.nodes.map((node) => [node.id, node]))
  assert.equal(byId.get("z3")?.parentId, "z2")
  assert.equal(byId.get("z4")?.parentId, undefined)
  assert.deepEqual(byId.get("z4")?.position, { x: 130, y: 130 })
  assert.equal(byId.get("under-plain")?.parentId, undefined)
  assert.deepEqual(byId.get("under-plain")?.position, { x: 505, y: 505 })
  assert.deepEqual(byId.get("orphan")?.position, { x: 7, y: 7 })
  // React Flow gets parents first too.
  const ids = normalizeHierarchy(live).map((node) => node.id)
  assert.ok(ids.indexOf("z1") < ids.indexOf("z2") && ids.indexOf("z2") < ids.indexOf("z3"))
})

check("group into a zone wraps the selection with padding and keeps positions", () => {
  const nodes = [
    zoneRecord("outer", 1000, 1000, { width: 800, height: 600 }),
    childRecord("a", "outer", 100, 100),
    childRecord("b", "outer", 400, 200),
    childRecord("c", undefined, 0, 0),
  ] as unknown as AnyNode[]
  const before = absoluteOf(nodes)
  const grouped = groupIntoZone(nodes, new Set(["a", "b"]))
  assert.ok(grouped)
  assert.equal(grouped.zone.parentId, "outer")
  assert.equal(grouped.zone.type, "canvasZone")
  const after = [
    ...nodes.map((node) => {
      const placement = grouped.placements.find((p) => p.id === node.id)
      return placement ? withPlacement(node, placement) : node
    }),
    grouped.zone,
  ]
  const moved = absoluteOf(after)
  assert.deepEqual(moved.a, before.a)
  assert.deepEqual(moved.b, before.b)
  assert.equal(readHierarchy(after).parents.get("a"), grouped.zone.id)
  // 40 px padding, plus room for the title on top.
  assert.deepEqual(moved[grouped.zone.id], { x: 1100 - 40, y: 1100 - 40 - 24 })
  assert.equal(grouped.zone.width, 300 + 160 + 80)
  // Nodes in different zones are grouped at the top level.
  const mixed = groupIntoZone(nodes, new Set(["a", "c"]))
  assert.equal(mixed?.zone.parentId, undefined)
  // A zone and its child: only the zone moves in, the child follows it.
  const withParent = groupIntoZone(nodes, new Set(["outer", "a"]))
  assert.deepEqual(withParent?.placements.map((p) => p.id), ["outer"])
  // No room for a fourth level.
  const deep = [
    zoneRecord("z1", 0, 0),
    zoneRecord("z2", 0, 0, { parentId: "z1" }),
    zoneRecord("z3", 0, 0, { parentId: "z2" }),
    childRecord("a", "z3", 0, 0),
  ] as unknown as AnyNode[]
  assert.equal(groupIntoZone(deep, new Set(["a"])), null)
  assert.ok(groupIntoZone(deep, new Set(["z1"])) === null)
  assert.equal(groupIntoZone(nodes, new Set()), null)
})

check("ungroup moves children to the outer zone without moving them", () => {
  const nodes = [
    zoneRecord("outer", 100, 100, { width: 900, height: 900 }),
    zoneRecord("inner", 50, 50, { parentId: "outer" }),
    childRecord("a", "inner", 10, 20),
    childRecord("b", "inner", 30, 40),
  ] as unknown as AnyNode[]
  const before = absoluteOf(nodes)
  const placements = ungroupZone(nodes, "inner")
  assert.deepEqual(placements.map((p) => [p.id, p.parentId]), [["a", "outer"], ["b", "outer"]])
  const after = nodes
    .filter((node) => node.id !== "inner")
    .map((node) => {
      const placement = placements.find((p) => p.id === node.id)
      return placement ? withPlacement(node, placement) : node
    })
  assert.deepEqual(absoluteOf(after).a, before.a)
  assert.deepEqual(absoluteOf(after).b, before.b)
  // At the top level, the parent is removed.
  const top = ungroupZone(nodes, "outer")
  assert.deepEqual(top.map((p) => [p.id, p.parentId]), [["inner", null]])
  assert.equal("parentId" in withPlacement(nodes[1], top[0]), false)
})

check("nodes dropped inside a zone join it, dragged out leave it", () => {
  const nodes = [
    zoneRecord("vpc", 0, 0, { width: 1000, height: 1000 }),
    zoneRecord("subnet", 100, 100, { parentId: "vpc", width: 300, height: 300 }),
    childRecord("in-subnet", undefined, 150, 150),
    childRecord("outside", undefined, 2000, 2000),
    childRecord("leaving", "subnet", 900, 900),
  ] as unknown as AnyNode[]
  const hierarchy = readHierarchy(nodes)
  // Center (230, 190) is inside the subnet, the deepest zone there.
  const joined = adoptionOf(hierarchy, "in-subnet")
  assert.deepEqual(joined, { id: "in-subnet", parentId: "subnet", position: { x: 50, y: 50 } })
  assert.equal(adoptionOf(hierarchy, "outside"), null)
  // Center at (1080, 1040): outside the subnet and the VPC.
  const left = adoptionOf(hierarchy, "leaving")
  assert.deepEqual(left, { id: "leaving", parentId: null, position: { x: 1000, y: 1000 } })
  // A zone never joins itself or a zone inside it.
  assert.equal(adoptionOf(hierarchy, "vpc"), null)
  // A zone that would make a fourth level stays out.
  const deep = [
    zoneRecord("z1", 0, 0, { width: 1000, height: 1000 }),
    zoneRecord("z2", 0, 0, { parentId: "z1", width: 1000, height: 1000 }),
    zoneRecord("z3", 0, 0, { parentId: "z2", width: 1000, height: 1000 }),
    zoneRecord("new", 100, 100, { width: 100, height: 100 }),
  ] as unknown as AnyNode[]
  assert.equal(adoptionOf(readHierarchy(deep), "new")?.parentId, "z2")
})

check("deleting a zone: zone only keeps its content, everything spares locked nodes", () => {
  const nodes = [
    zoneRecord("outer", 100, 100, { width: 900, height: 900 }),
    zoneRecord("inner", 50, 50, { parentId: "outer" }),
    childRecord("a", "inner", 10, 20),
    { ...childRecord("locked", "inner", 30, 40), data: { label: "l", color: "blue", shape: "rectangle", locked: true } },
  ] as unknown as AnyNode[]
  const chosen = new Set(["inner"])
  assert.equal(itemsLeftInside(nodes, chosen), 2)
  assert.equal(itemsLeftInside(nodes, new Set(["inner", "a", "locked"])), 0)
  const only = planZoneDeletion(nodes, chosen, "zone", () => false)
  assert.deepEqual([...only.removed], ["inner"])
  assert.deepEqual(only.placements.map((p) => [p.id, p.parentId, p.position]), [
    ["a", "outer", { x: 60, y: 70 }],
    ["locked", "outer", { x: 80, y: 90 }],
  ])
  const everything = planZoneDeletion(nodes, chosen, "everything", (id) => id === "locked")
  assert.deepEqual([...everything.removed].sort(), ["a", "inner"])
  assert.deepEqual(everything.placements.map((p) => [p.id, p.parentId]), [["locked", "outer"]])
  const all = planZoneDeletion(nodes, new Set(["outer"]), "zone", () => false)
  assert.deepEqual(all.placements.map((p) => [p.id, p.parentId, p.position]), [["inner", null, { x: 150, y: 150 }]])
})

check("duplicates follow their zone; zone copies take their content", () => {
  const nodes = [
    zoneRecord("z", 0, 0),
    childRecord("a", "z", 10, 10),
    { id: "n", type: "canvasNote", position: { x: 5, y: 5 }, width: 200, parentId: "z", data: { text: "why", tone: "risk" } },
  ] as unknown as AnyNode[]
  const childOnly = duplicateItems([nodes[1]], [])
  assert.equal(childOnly.nodes[0].parentId, "z")
  assert.deepEqual(childOnly.nodes[0].position, { x: 10 + DUPLICATE_OFFSET, y: 10 + DUPLICATE_OFFSET })
  const withZone = duplicateItems([nodes[2], nodes[0], nodes[1]], [])
  const zoneCopy = withZone.nodes.find((node) => node.type === "canvasZone")
  assert.ok(zoneCopy && zoneCopy.id !== "z")
  assert.equal(withZone.nodes[0], zoneCopy)
  const copies = withZone.nodes.filter((node) => node.type !== "canvasZone")
  assert.ok(copies.every((node) => node.parentId === zoneCopy.id))
  assert.deepEqual(copies.find((node) => node.type === "canvasNote")?.data, { text: "why", tone: "risk" })
  // Copies stay where the original is inside the copied zone.
  assert.deepEqual(copies.find((node) => node.type === "canvasNode")?.position, { x: 10, y: 10 })
  // And they save.
  assert.ok(parseCanvasSnapshot(JSON.parse(JSON.stringify(toCanvasSnapshot([...nodes, ...withZone.nodes], [])))))
})

check("layers: zones restack among zones, other nodes among other nodes", () => {
  const nodes = [
    zoneRecord("z1", 0, 0, { zIndex: 2 }),
    zoneRecord("z2", 0, 0),
    { ...childRecord("a", undefined, 0, 0), zIndex: -5 },
    childRecord("b", undefined, 0, 0),
  ] as unknown as AnyNode[]
  const layers = restackLayers(nodes, new Set(["z2", "b"]), "front")
  assert.equal(layers.get("z2"), 3)
  assert.equal(layers.get("b"), 1)
})

check("the spec prompt lists zones, where components run, and notes by tone", () => {
  const loaded = parseCanvasSnapshot({
    nodes: [
      zoneRecord("vpc", 0, 0, { data: { label: "Prod VPC", zoneKind: "vpc", color: "blue" } }),
      zoneRecord("private", 10, 40, { parentId: "vpc", data: { label: "", zoneKind: "subnet-private", color: "teal" } }),
      { ...childRecord("api", "private", 20, 20), data: { label: "Orders API", color: "blue", shape: "rectangle", kind: "service" } },
      { id: "d", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Use Postgres:\nwe need joins", tone: "decision" } },
      { id: "t", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Eventual consistency for search", tone: "tradeoff" } },
      { id: "r", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "Single region", tone: "risk" } },
      { id: "e", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "  ", tone: "info" } },
      { id: "title", type: "canvasText", position: { x: 0, y: 0 }, data: { text: "Checkout flow — v2" } },
    ],
    edges: [],
  })
  assert.ok(loaded)
  const text = describeCanvasForSpec(loaded.nodes, [])
  assert.match(text, /Components \(1\):/)
  assert.match(text, /"Orders API": kind: Service .*; in unnamed private subnet "private" › "Prod VPC" \(VPC\)/)
  assert.match(text, /Zones \(2\):/)
  assert.match(text, /- "Prod VPC" \(VPC\): holds unnamed private subnet "private"/)
  assert.match(text, /, inside "Prod VPC" \(VPC\): holds "Orders API"/)
  assert.match(text, /Notes \(3\):/)
  assert.match(text, /- decision: "Use Postgres: we need joins"/)
  assert.match(text, /- trade-off: "Eventual consistency for search"/)
  assert.match(text, /- risk: "Single region"/)
  assert.match(text, /Free texts \(1\):\n- "Checkout flow — v2"/)
  // The spec has a decisions and trade-offs section in both languages.
  assert.ok(SPEC_SECTIONS.en.includes("Decisions and trade-offs"))
  assert.equal(SPEC_SECTIONS.en.length, SPEC_SECTIONS.fr.length)
})

check("zone kinds and note tones have messages in both languages", () => {
  for (const messages of [enMessages, frMessages]) {
    for (const kind of ["region", "availability-zone", "vpc", "subnet-public", "subnet-private", "cluster", "tier", "trust-boundary", "group"]) {
      assert.ok((messages.canvas.zone.kinds as Record<string, string>)[kind], kind)
    }
    for (const tone of ["info", "tradeoff", "risk", "decision"]) {
      assert.ok((messages.canvas.note.tones as Record<string, string>)[tone], tone)
    }
  }
})

check("a note's layout height grows with its text", () => {
  assert.equal(estimateNoteHeight("Short"), 80)
  const long = estimateNoteHeight("Assumed: 10k req/s peak, 100M URLs stored for 5 years, global users, p99 redirect under 50 ms.")
  assert.ok(long > 80 && long % 20 === 0, String(long))
  assert.ok(estimateNoteHeight("a\nb\nc") > estimateNoteHeight("abc"))
})

/** A component at a top-left corner, for the review checks. */
function box(id: string, x: number, y: number, extra: Partial<ComponentNode> = {}): ComponentNode {
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x, y },
    width: 160,
    height: 80,
    ...extra,
    data: { label: id, color: "blue", shape: "rectangle", ...extra.data },
  }
}

function zone(id: string, x: number, y: number, width: number, height: number, parentId?: string): ZoneNode {
  return {
    id,
    type: CANVAS_ZONE_TYPE,
    position: { x, y },
    width,
    height,
    ...(parentId && { parentId }),
    data: { label: id, zoneKind: "subnet-private", color: "neutral" },
  }
}

const touchedOnly = (nodes: string[] = [], edges: string[] = []) => ({
  nodes: new Set(nodes),
  edges: new Set(edges),
})

check("design review reports connections drawn on top of each other (spec 50)", () => {
  const nodes: CanvasNode2[] = [box("hub", 0, 0), box("up", 500, -240), box("down", 500, 240)]
  const link = (id: string, target: string, handles: boolean): CanvasEdge => ({
    id,
    type: CANVAS_EDGE_TYPE,
    source: "hub",
    target,
    ...(handles ? { sourceHandle: "right", targetHandle: "left" } : { sourceHandle: null, targetHandle: null }),
    data: { label: "calls" },
  })
  // Two old edges from the same handle share their first stretch.
  const shared = reviewDesign(nodes, [link("a", "up", true), link("b", "down", true)], touchedOnly([], ["a"]))
  assert.equal(shared.issues.overlappingLines, 1)
  assert.match(shared.details.join("\n"), /drawn on top of each other/)
  assert.equal(reviewDesign(nodes, [link("a", "up", true), link("b", "down", true)], touchedOnly()).issues.overlappingLines, 0)
  // Automatic ends spread, so the same two connections are fine.
  assert.equal(reviewDesign(nodes, [link("a", "up", false), link("b", "down", false)], touchedOnly([], ["a", "b"])).issues.overlappingLines, 0)
})

check("design review moves the run's overlapping items, never locked or older ones", () => {
  const nodes: CanvasNode2[] = [box("old", 0, 0), box("new", 20, 20)]
  const review = reviewDesign(nodes, [], touchedOnly(["new"]))
  assert.deepEqual(review.moved, ["new"])
  assert.equal(review.fixed.overlaps, 1)
  assert.equal(review.issues.overlaps, 0)
  const moved = review.nodes.find((node) => node.id === "new") as CanvasNode2
  assert.ok(!boxesOverlap(moved, nodes[0]))
  // The older node keeps its identity.
  assert.equal(review.nodes[0], nodes[0])

  const locked = [box("old", 0, 0), box("new", 20, 20, { data: { label: "new", color: "blue", shape: "rectangle", locked: true } })]
  const kept = reviewDesign(locked, [], touchedOnly(["new"]))
  assert.deepEqual(kept.moved, [])
  assert.equal(kept.issues.overlaps, 1)
  assert.match(kept.details.join("\n"), /"new" overlaps "old"|"old" overlaps "new"/)

  // People's own overlaps are left alone.
  const untouched = reviewDesign([box("a", 0, 0), box("b", 20, 20)], [], touchedOnly())
  assert.equal(untouched.changed.length, 0)
  assert.equal(untouched.issues.overlaps, 0)
})

check("design review grows a zone around what it holds, without moving it on screen", () => {
  // The child sticks out on the right and above the zone.
  const nodes: CanvasNode2[] = [zone("z", 100, 100, 200, 120), box("c", 150, -20, { parentId: "z" })]
  const before = readHierarchy(nodes).absolute.get("c")
  const review = reviewDesign(nodes, [], touchedOnly(["c"]))
  assert.equal(review.fixed.zonesGrown, 1)
  const after = readHierarchy(review.nodes)
  assert.deepEqual(after.absolute.get("c"), before)
  const grown = review.nodes.find((node) => node.id === "z") as ZoneNode
  const child = { position: after.absolute.get("c") as { x: number; y: number }, width: 160, height: 80 }
  assert.ok(grown.position.y <= child.position.y - 40 - 24, "room for the title")
  assert.ok(grown.position.x + (grown.width ?? 0) >= child.position.x + 160 + 40, "padding on the right")
  assert.ok(grown.position.y + (grown.height ?? 0) >= child.position.y + 80 + 40, "padding below")
  assert.equal(review.issues.zoneConflicts, 0)
})

check("design review counts zone conflicts and unlabeled connections", () => {
  const nodes: CanvasNode2[] = [
    zone("a", 0, 0, 400, 300),
    zone("b", 300, 100, 400, 300),
    box("stray", 40, 120),
    box("x", 1000, 0),
    box("y", 1240, 0),
  ]
  const edges: CanvasEdge[] = [
    { id: "e1", type: CANVAS_EDGE_TYPE, source: "x", target: "y", data: { label: "" } },
    { id: "e2", type: CANVAS_EDGE_TYPE, source: "y", target: "x", data: { label: "reads" } },
    { id: "e3", type: CANVAS_EDGE_TYPE, source: "x", target: "y", data: { label: " " } },
  ]
  const review = reviewDesign(nodes, edges, touchedOnly(["a", "b"], ["e1", "e2"]))
  // a overlaps b; the stray node sits on a without being in it.
  assert.equal(review.issues.zoneConflicts, 2)
  // e3 was not touched by the run.
  assert.equal(review.issues.unlabeledEdges, 1)
  // "reads" is a verb, not a request (spec 51).
  assert.equal(review.issues.vagueLabels, 1)
  assert.ok(hasDesignIssues(review.issues))
  assert.ok(!hasDesignIssues(reviewDesign([box("solo", 0, 0)], [], touchedOnly(["solo"])).issues))
})

// ---------------------------------------------------------------------------
// The design agent's tools (spec 41), against an in-memory flow.

/** An in-memory stand-in for Liveblocks' `MutableFlow`. */
class MemoryFlow {
  nodes: CanvasNode2[] = []
  edges: CanvasEdge[] = []
  getNode = (id: string) => this.nodes.find((node) => node.id === id)
  getEdge = (id: string) => this.edges.find((edge) => edge.id === id)
  addNode = (node: CanvasNode2) => {
    this.nodes = [...this.nodes, node]
  }
  addNodes = (nodes: CanvasNode2[]) => nodes.forEach(this.addNode)
  updateNode = (id: string, change: Partial<CanvasNode2> | ((node: CanvasNode2) => CanvasNode2)) => {
    this.nodes = this.nodes.map((node) =>
      node.id !== id ? node : typeof change === "function" ? change(node) : (withoutUndefined({ ...node, ...change }) as CanvasNode2),
    )
  }
  updateNodeData = (id: string, partial: Record<string, unknown>) => {
    this.nodes = this.nodes.map((node) =>
      node.id === id ? ({ ...node, data: withoutUndefined({ ...node.data, ...partial }) } as CanvasNode2) : node,
    )
  }
  removeNode = (id: string) => {
    this.nodes = this.nodes.filter((node) => node.id !== id)
  }
  removeNodes = (ids: string[]) => ids.forEach(this.removeNode)
  addEdge = (edge: CanvasEdge) => {
    this.edges = [...this.edges, edge]
  }
  addEdges = (edges: CanvasEdge[]) => edges.forEach(this.addEdge)
  updateEdge = (id: string, partial: Partial<CanvasEdge>) => {
    this.edges = this.edges.map((edge) => (edge.id === id ? { ...edge, ...partial } : edge))
  }
  updateEdgeData = (id: string, partial: Record<string, unknown>) => {
    this.edges = this.edges.map((edge) =>
      edge.id === id ? ({ ...edge, data: withoutUndefined({ ...edge.data, ...partial }) } as CanvasEdge) : edge,
    )
  }
  removeEdge = (id: string) => {
    this.edges = this.edges.filter((edge) => edge.id !== id)
  }
  removeEdges = (ids: string[]) => ids.forEach(this.removeEdge)
  toJSON = () => ({ nodes: this.nodes, edges: this.edges })
}

/** Liveblocks' reconcile deletes keys set to `undefined`. */
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T
}

function designTools(flow: MemoryFlow) {
  const tally = createTally()
  const changes = createRunChanges()
  const write = async (change: (flow: never) => void) => change(flow as never)
  const tools = createCanvasTools({
    roomId: "check",
    presence: { moveTo: async () => {} },
    tally,
    changes,
    write: write as FlowWriter,
  }) as unknown as Record<string, { inputSchema: { validate: (value: unknown) => Promise<{ success: boolean; value?: unknown; error?: Error }> }; execute: (input: unknown, options: unknown) => Promise<{ ok: boolean; message: string }> }>
  /** Validates the input like the AI SDK does, then runs the tool. */
  async function call(name: string, raw: Record<string, unknown>) {
    const parsed = await tools[name].inputSchema.validate(raw)
    if (!parsed.success) return { ok: false, message: parsed.error?.message ?? "invalid" }
    return tools[name].execute(parsed.value, { toolCallId: "check", messages: [], context: {} })
  }
  return { call, tally, changes, write: write as FlowWriter }
}

checkAsync("design tools: catalog components, labeled edges, locked nodes", async () => {
  const flow = new MemoryFlow()
  flow.addNode(box("guarded", 0, 400, { data: { label: "Guarded", color: "blue", shape: "rectangle", locked: true } }))
  const { call, tally, changes } = designTools(flow)

  assert.ok((await call("addNode", { id: "api", label: "Links API", kind: "service", x: 480, y: 0 })).ok)
  assert.ok((await call("addNode", { id: "cache", label: "Link Cache", tech: "Redis", x: 720, y: 0 })).ok)
  const cache = flow.getNode("cache") as ComponentNode
  assert.equal(cache.data.kind, "cache")
  assert.equal(cache.data.tech, "redis")
  assert.equal(cache.data.shape, componentKindOf("cache").shape)
  // Components are drawn as their icon; an explicit shape is kept.
  assert.equal(cache.data.display, "icon")
  assert.deepEqual({ width: cache.width, height: cache.height }, ICON_NODE_SIZE)

  // A new edge needs its action; the protocol gives its usual flow.
  assert.equal((await call("addEdge", { source: "api", target: "cache" })).ok, false)
  const linked = await call("addEdge", { source: "api", target: "cache", label: "GET url:{code}", protocol: "Redis" })
  assert.ok(linked.ok)
  assert.doesNotMatch(linked.message, /vague/)
  const edge = flow.edges[0]
  assert.equal(edge.data?.label, "GET url:{code}")
  assert.equal(edge.data?.protocol, "redis")
  assert.equal(edge.data?.routing, undefined, "elbow by default")
  assert.ok((await call("updateEdge", { source: "api", target: "cache", note: "≈ 1 ms", arrowheads: { start: "arrow" } })).ok)
  assert.equal(flow.edges[0].data?.note, "≈ 1 ms")
  assert.deepEqual(flow.edges[0].data?.arrowheads, { start: "arrow", end: "arrow" })
  assert.equal((await call("updateEdge", { id: edge.id })).ok, false, "nothing to change")
  const badKind = await call("addNode", { id: "bad", label: "Bad", kind: "database", x: 0, y: 0 })
  assert.equal(badKind.ok, false)
  assert.match(badKind.message, /must be one of: .*sql-database/)

  // Locked: never moved, changed, deleted or grouped; connections allowed.
  for (const [name, input] of [
    ["moveNode", { id: "guarded", x: 900, y: 900 }],
    ["resizeNode", { id: "guarded", width: 300, height: 200 }],
    ["updateNode", { id: "guarded", label: "Renamed" }],
    ["deleteNode", { id: "guarded" }],
    ["addZone", { id: "z", label: "Z", zoneKind: "group", nodeIds: ["guarded"] }],
  ] as const) {
    const outcome = await call(name, input)
    assert.equal(outcome.ok, false, name)
    assert.match(outcome.message, /locked/, name)
  }
  assert.deepEqual((flow.getNode("guarded") as ComponentNode).position, { x: 0, y: 400 })
  assert.equal((flow.getNode("guarded") as ComponentNode).data.label, "Guarded")
  const audits = await call("addEdge", { source: "api", target: "guarded", label: "audits" })
  assert.ok(audits.ok)
  assert.match(audits.message, /vague/, "a verb alone is reported, not refused")

  assert.equal(tally.nodesAdded, 2)
  assert.equal(tally.edgesAdded, 2)
  assert.equal(tally.edgesUpdated, 1)
  assert.ok(changes.nodes.has("api") && !changes.nodes.has("guarded"))

  const description = describeCanvas(flow.nodes, flow.edges)
  assert.match(description, /id "guarded": "Guarded" .*LOCKED/)
  assert.match(description, /id "cache": "Link Cache" \(kind cache, tech "Redis"/)
})

checkAsync("design tools: zones wrap nodes in place, refuse covering others, nest, and release on delete", async () => {
  const flow = new MemoryFlow()
  const { call, tally } = designTools(flow)
  await call("addNode", { id: "lb", label: "LB", kind: "load-balancer", x: 0, y: 0 })
  await call("addNode", { id: "api", label: "API", kind: "service", x: 480, y: 0 })
  await call("addNode", { id: "db", label: "DB", kind: "sql-database", x: 480, y: 400 })
  await call("addNode", { id: "mid", label: "Middle", kind: "worker", x: 480, y: 200 })
  const before = readHierarchy(flow.nodes).absolute

  // A zone around api and db would cover "mid", which is not listed.
  const covering = await call("addZone", { id: "private", label: "Private subnet", zoneKind: "subnet-private", nodeIds: ["api", "db"] })
  assert.equal(covering.ok, false)
  assert.match(covering.message, /"mid"/)
  assert.equal(flow.getNode("private"), undefined)

  assert.ok((await call("addZone", { id: "private", label: "Private subnet", zoneKind: "subnet-private", nodeIds: ["api", "db", "mid"] })).ok)
  assert.ok((await call("addZone", { id: "public", label: "Public subnet", zoneKind: "subnet-public", nodeIds: ["lb"] })).ok)
  assert.ok((await call("addZone", { id: "vpc", label: "VPC", zoneKind: "vpc", nodeIds: ["private", "public"] })).ok)
  assert.equal(tally.zonesAdded, 3)
  const hierarchy = readHierarchy(flow.nodes)
  assert.equal(hierarchy.parents.get("api"), "private")
  assert.equal(hierarchy.parents.get("private"), "vpc")
  assert.equal(hierarchy.parents.get("public"), "vpc")
  for (const id of ["lb", "api", "db", "mid"]) {
    assert.deepEqual(hierarchy.absolute.get(id), before.get(id), `${id} stays in place`)
  }
  assert.equal((flow.getNode("vpc") as ZoneNode).data.zoneKind, "vpc")

  // A component placed inside a zone's area joins it.
  assert.ok((await call("addNode", { id: "worker", label: "Worker", kind: "worker", x: 480, y: 600 })).ok)
  // ...unless that spot is outside: it is at the top level.
  const outside = readHierarchy(flow.nodes).parents.get("worker")
  assert.ok(outside === undefined || outside === "private" || outside === "vpc")

  assert.ok((await call("deleteNode", { id: "vpc" })).ok)
  const after = readHierarchy(flow.nodes)
  assert.equal(after.parents.get("private"), undefined)
  assert.deepEqual(after.absolute.get("api"), before.get("api"))
  assert.match(describeCanvas(flow.nodes, flow.edges), /Zones \(2\):\n- id "private": "Private subnet" \(subnet-private\), from/)
})

checkAsync("design tools: notes find free space near their node", async () => {
  const flow = new MemoryFlow()
  const { call, tally } = designTools(flow)
  await call("addNode", { id: "api", label: "API", kind: "service", x: 0, y: 0 })
  await call("addNode", { id: "below", label: "Below", kind: "service", x: 0, y: 160 })
  const outcome = await call("addNote", { text: "Single region: a regional outage takes the service down.", tone: "risk", near: "api" })
  assert.ok(outcome.ok, outcome.message)
  assert.equal((await call("addNote", { text: "x", tone: "info", near: "missing" })).ok, false)
  assert.ok((await call("addNote", { text: "Assumed: 1k req/s", tone: "info" })).ok)
  assert.equal(tally.notesAdded, 2)
  const sized = withLayoutSizes(flow.nodes)
  const absolute = readHierarchy(sized).absolute
  const boxes = sized.map((node) => ({ id: node.id, position: absolute.get(node.id) ?? node.position, width: node.width, height: node.height }))
  for (const a of boxes) {
    for (const b of boxes) {
      if (a.id < b.id) assert.ok(!boxesOverlap(a, b), `${a.id} overlaps ${b.id}`)
    }
  }
  const risk = flow.nodes.find((node) => node.type === CANVAS_NOTE_TYPE && (node as NoteNode).data.tone === "risk") as NoteNode
  assert.equal(risk.height, undefined, "a note's height is never stored")
  assert.match(describeCanvas(flow.nodes, flow.edges), /Notes \(2\):\n- id "note-1": risk "Single region/)
})

checkAsync("design review applies its fixes through the writer", async () => {
  const flow = new MemoryFlow()
  flow.addNode(box("old", 0, 0))
  flow.addNode(box("new", 10, 10))
  flow.addNode(box("other", 600, 0))
  flow.addEdge({ id: "e", type: CANVAS_EDGE_TYPE, source: "new", target: "other", sourceHandle: "right", targetHandle: "left", data: { label: "" } })
  const { write } = designTools(flow)
  const outcome = await applyDesignReview("check", touchedOnly(["new"], ["e"]), write)
  assert.equal(outcome.fixed.overlaps, 1)
  assert.deepEqual(outcome.issues, { unlabeledEdges: 1, vagueLabels: 0, overlaps: 0, zoneConflicts: 0, overlappingLines: 0 })
  assert.ok(!boxesOverlap(flow.getNode("new") as CanvasNode2, flow.getNode("old") as CanvasNode2))
})

check("spec sections cover spec 41's outline in both languages", () => {
  assert.equal(SPEC_SECTIONS.en.length, 11)
  assert.equal(SPEC_SECTIONS.fr.length, 11)
  for (const heading of ["Requirements", "Architecture by zone", "Data flows", "Consistency and caching", "Decisions and trade-offs", "Risks", "Open questions"]) {
    assert.ok(SPEC_SECTIONS.en.includes(heading), heading)
  }
  const prompt = specInstructions("en")
  assert.match(prompt, /## Data flows: the main flows as numbered steps, one step per labeled connection/)
  assert.match(prompt, /how it scales and how it fails/)
  assert.match(prompt, /Assumed:/)
})

check("design instructions follow the senior method in both languages", () => {
  const en = designInstructions("en")
  for (const rule of [/Assumed:/, /never a bare "Database"/, /a label that is the concrete request/, /POST \/api\/links/, /drawn as its technology's icon/, /flow "async"/, /flow "replication"/, /public subnet/, /1 to 3 notes/, /about 20 components/, /LOCKED/]) {
    assert.match(en, rule)
  }
  assert.match(designInstructions("fr"), /Hypothèse/)
})

check("copy / paste: zones lifted, edges kept, fresh IDs, each paste further", () => {
  const zone = { id: "zone-1", type: CANVAS_ZONE_TYPE, position: { x: 100, y: 100 }, width: 400, height: 300, data: { label: "VPC", zoneKind: "vpc" as const, color: "neutral" as const } }
  const inner = { id: "a", type: CANVAS_NODE_TYPE, parentId: "zone-1", position: { x: 20, y: 30 }, width: 120, height: 60, selected: true, data: { label: "API", color: "blue" as const, shape: "rectangle" as const } }
  const outer = { id: "b", type: CANVAS_NODE_TYPE, position: { x: 700, y: 100 }, width: 120, height: 60, selected: true, data: { label: "DB", color: "orange" as const, shape: "cylinder" as const } }
  const other = { id: "c", type: CANVAS_NODE_TYPE, position: { x: 900, y: 100 }, width: 120, height: 60, data: { label: "Cache", color: "red" as const, shape: "rectangle" as const } }
  const edges = [
    { id: "e1", type: CANVAS_EDGE_TYPE, source: "a", target: "b", sourceHandle: "right", targetHandle: "left", data: { label: "reads", protocol: "sql" } },
    { id: "e2", type: CANVAS_EDGE_TYPE, source: "b", target: "c", data: { label: "" } },
  ]
  const text = copySelection([zone, inner, outer, other] as CanvasNode2[], edges as Parameters<typeof copySelection>[1])
  assert.ok(text)
  const snapshot = readClipboard(text)
  assert.ok(snapshot)
  assert.equal(snapshot.nodes.length, 2)
  assert.equal(snapshot.edges.length, 1)
  const lifted = snapshot.nodes.find((node) => node.id === "a")
  assert.deepEqual(lifted?.position, { x: 120, y: 130 })
  assert.equal(lifted?.parentId, undefined)
  const first = pastedItems(snapshot, 1)
  const second = pastedItems(snapshot, 2)
  assert.ok(first.nodes.every((node) => !["a", "b"].includes(node.id) && node.selected))
  const api = (nodes: CanvasNode2[]) => nodes.find((node) => "label" in node.data && node.data.label === "API")
  assert.deepEqual(api(first.nodes)?.position, { x: 140, y: 150 })
  assert.deepEqual(api(second.nodes)?.position, { x: 160, y: 170 })
  const ids = new Set(first.nodes.map((node) => node.id))
  assert.ok(ids.has(first.edges[0].source) && ids.has(first.edges[0].target))
  assert.equal(first.edges[0].data?.protocol, "sql")
  assert.equal(copySelection([other] as CanvasNode2[], []), null)
  assert.equal(readClipboard("hello"), null)
  assert.equal(readClipboard(JSON.stringify({ format: "ghost-ai/canvas@1", snapshot: { nodes: [{ id: 1 }], edges: [] } })), null)
})

check("motion tokens parse in ms and s", () => {
  assert.equal(cssTimeToMs("250ms"), 250)
  assert.equal(cssTimeToMs(" 0.25s"), 250)
  assert.equal(cssTimeToMs("fast"), null)
})

check("alignment guides snap within the threshold only", () => {
  const neighbor = { x: 0, y: 0, width: 100, height: 50 }
  const near = alignToNeighbors({ x: 4, y: 200, width: 100, height: 50 }, [neighbor], 6)
  assert.equal(near.x, 0)
  assert.equal(near.y, 200)
  assert.ok(near.guides.some((guide) => guide.orientation === "vertical" && guide.at === 0 && guide.from === 0 && guide.to === 250))
  const center = alignToNeighbors({ x: 300, y: 2, width: 40, height: 46 }, [neighbor], 6)
  assert.equal(center.y, 2)
  const centered = alignToNeighbors({ x: 300, y: 4, width: 40, height: 40 }, [neighbor], 6)
  assert.equal(centered.y, 5)
  assert.ok(centered.guides.some((guide) => guide.orientation === "horizontal" && guide.at === 25))
  const far = alignToNeighbors({ x: 20, y: 200, width: 100, height: 50 }, [neighbor], 6)
  assert.deepEqual(far, { x: 20, y: 200, guides: [] })
})

check("the shortcuts table drives the keys and the sheet, in both languages", () => {
  const key = (key: string, mods: { ctrl?: boolean; shift?: boolean; alt?: boolean } = {}) => ({
    key,
    ctrlKey: Boolean(mods.ctrl),
    metaKey: false,
    shiftKey: Boolean(mods.shift),
    altKey: Boolean(mods.alt),
  })
  assert.ok(matchesShortcut(key("z", { ctrl: true }), "undo"))
  assert.ok(!matchesShortcut(key("Z", { ctrl: true, shift: true }), "undo"))
  assert.ok(matchesShortcut(key("Z", { ctrl: true, shift: true }), "redo"))
  assert.ok(matchesShortcut(key("y", { ctrl: true }), "redo"))
  assert.ok(matchesShortcut(key("G", { ctrl: true, shift: true }), "ungroup"))
  assert.ok(!matchesShortcut(key("G", { ctrl: true, shift: true }), "group"))
  assert.ok(matchesShortcut({ ...key("k"), metaKey: true }, "commandPalette"))
  assert.ok(matchesShortcut(key("?", { shift: true }), "shortcuts"))
  assert.ok(matchesShortcut(key("S", { shift: true }), "snapToGrid"))
  assert.ok(!matchesShortcut(key("s"), "snapToGrid"))
  assert.ok(matchesShortcut(key("i"), "toggleAi"))
  assert.ok(!matchesShortcut(key("i", { alt: true }), "toggleAi"))
  assert.ok(!matchesShortcut(key("c", { ctrl: true }), "copy"), "copy is handled by the copy event")
  const sheet = shortcutSheet()
  assert.deepEqual(Object.keys(sheet), [...SHORTCUT_GROUPS])
  assert.ok(sheet.ai.length >= 3 && sheet.tools.length === 11)
  for (const [locale, messages] of LOCALES) {
    const help = (messages.canvas as MessageTree).help as MessageTree
    for (const group of SHORTCUT_GROUPS) {
      assert.ok((help.groups as MessageTree)[group], `${locale} group ${group}`)
      for (const row of sheet[group]) {
        if (row.label.type === "shortcut") {
          assert.ok((help.actions as MessageTree)[row.label.id], `${locale} ${row.label.id}`)
        }
      }
    }
  }
})

check("the command palette search is bilingual, accent-insensitive and fuzzy", () => {
  const shortcuts = ["Keyboard shortcuts", ...enMessages.commandPalette.keywords.shortcuts.split(" ")]
  assert.equal(commandScore("redis", shortcuts), 0, "no fuzzy match across words")
  const newProject = ["New project", ...enMessages.commandPalette.keywords.newProject.split(" ")]
  assert.ok(commandScore("nouveau projet", newProject) > 0)
  assert.ok(commandScore("new", newProject) > commandScore("prj", newProject))
  assert.ok(commandScore("prj", newProject) > 0)
  assert.equal(commandScore("zzz", newProject), 0)
  const queue = ALL_ITEMS.find((item) => item.id === "kind:message-queue")
  assert.ok(queue)
  assert.ok(commandScore("file d’attente", ["Queue", ...libraryItemTerms(queue)]) > 0)
  const redis = ALL_ITEMS.find((item) => item.id === "tech:redis")
  assert.ok(redis)
  assert.ok(commandScore("rds", ["Redis", ...libraryItemTerms(redis)]) > 0)
})

// ---------------------------------------------------------------- spec 47

function flowNode(id: string, x: number, y: number, extra: Partial<FlowNode["data"]> = {}): FlowNode {
  return {
    id,
    type: "canvasNode",
    position: { x, y },
    width: 120,
    height: 60,
    data: { label: id, color: "neutral", shape: "rectangle", ...extra },
  } as FlowNode
}

function flowEdge(id: string, source: string, target: string, data: FlowEdge["data"] = {}): FlowEdge {
  return { id, source, target, data: { label: id, ...data } }
}

/** Every connection reachable from `start` along its arrows (an independent walk). */
function reachableEdges(start: string, edges: readonly FlowEdge[]): Set<string> {
  const ways = (edge: FlowEdge): [string, string][] => {
    const heads = edge.data?.arrowheads ?? (edge.data?.flow === "replication" ? { start: "arrow", end: "arrow" } : { start: "none", end: "arrow" })
    const ways: [string, string][] = []
    if (heads.end !== "none" || heads.start === "none") ways.push([edge.source, edge.target])
    if (heads.start !== "none") ways.push([edge.target, edge.source])
    return ways
  }
  const seen = new Set([start])
  const found = new Set<string>()
  let frontier = [start]
  while (frontier.length > 0) {
    const next: string[] = []
    for (const edge of edges) {
      for (const [from, to] of ways(edge)) {
        if (!frontier.includes(from)) continue
        found.add(edge.id)
        if (!seen.has(to)) {
          seen.add(to)
          next.push(to)
        }
      }
    }
    frontier = next
  }
  return found
}

check("flows: entry points are components with nothing coming in, or clients, left to right", () => {
  const nodes = [
    flowNode("api", 400, 0),
    flowNode("worker", 0, 300),
    flowNode("app", 200, 0, { kind: "web-app" }),
    flowNode("db", 600, 0),
    flowNode("peerA", 0, 600),
    flowNode("peerB", 200, 600),
  ]
  const edges = [
    flowEdge("e1", "app", "api"),
    flowEdge("e2", "api", "db"),
    flowEdge("e3", "worker", "db"),
    // Two-way: both ends have something coming in.
    flowEdge("e4", "peerA", "peerB", { arrowheads: { start: "arrow", end: "arrow" } }),
    flowEdge("e5", "db", "app"),
  ]
  const flows = computeFlows(nodes, edges)
  // "app" has an incoming connection but is a client; "worker" has none.
  assert.deepEqual(flows.map((flow) => flow.id), ["worker", "app"])
  assert.equal(flows[1].name, "app")
  assert.equal(flows[1].kind, "web-app")
  assert.deepEqual(computeFlows(nodes, []), [], "no connection, no flow")
})

check("flows: breadth-first along the arrows, sync / stream / async / replication / dependency, then position", () => {
  const nodes = [
    flowNode("client", 0, 0, { kind: "user" }),
    flowNode("gateway", 200, 0),
    flowNode("dep", 400, 0),
    flowNode("queue", 400, 100),
    flowNode("syncLow", 400, 300),
    flowNode("syncHigh", 400, 200),
    flowNode("stream", 400, 400),
    flowNode("replica", 400, 500),
    flowNode("deep", 600, 0),
  ]
  const edges = [
    flowEdge("toGateway", "client", "gateway", { flow: "sync" }),
    flowEdge("toDep", "gateway", "dep", { flow: "dependency" }),
    flowEdge("toQueue", "gateway", "queue", { flow: "async" }),
    flowEdge("toSyncLow", "gateway", "syncLow", { flow: "sync" }),
    flowEdge("toSyncHigh", "gateway", "syncHigh"),
    flowEdge("toStream", "gateway", "stream", { flow: "stream" }),
    flowEdge("toReplica", "gateway", "replica", { flow: "replication" }),
    // One level deeper: after every connection of the level above.
    flowEdge("toDeep", "syncHigh", "deep", { flow: "sync" }),
  ]
  const [flow] = computeFlows(nodes, edges)
  assert.deepEqual(
    flow.steps.map((step) => step.edgeId),
    ["toGateway", "toSyncHigh", "toSyncLow", "toStream", "toQueue", "toReplica", "toDep", "toDeep"],
  )
  assert.deepEqual(flow.steps.map((step) => step.number), [1, 2, 3, 4, 5, 6, 7, 8])
  const replica = flow.steps.find((step) => step.edgeId === "toReplica")
  assert.equal(replica?.twoWay, true, "replication is two-way by default")
  assert.equal(flow.steps[0].source, "client")
  assert.equal(flow.steps[0].target, "gateway")
})

check("flows: each connection plays once and cycles stop there", () => {
  const nodes = [flowNode("x", 0, 0, { kind: "mobile-app" }), flowNode("a", 200, 0), flowNode("b", 400, 0), flowNode("c", 600, 0)]
  const edges = [
    flowEdge("xa", "x", "a"),
    flowEdge("ab", "a", "b"),
    flowEdge("bc", "b", "c"),
    flowEdge("ca", "c", "a"),
    flowEdge("ba", "b", "a"),
  ]
  const flows = computeFlows(nodes, edges)
  assert.equal(flows.length, 1)
  const ids = flows[0].steps.map((step) => step.edgeId)
  assert.deepEqual([...ids].sort(), ["ab", "ba", "bc", "ca", "xa"])
  assert.equal(new Set(ids).size, ids.length)
  // A pure cycle without a client has no entry point.
  assert.deepEqual(computeFlows(nodes.slice(1), edges.slice(1)), [])
})

check("flows: two-way connections go both ways; an arrow at the start only points back", () => {
  const nodes = [flowNode("x", 0, 0, { kind: "user" }), flowNode("a", 200, 0), flowNode("b", 400, 0), flowNode("c", 600, 0)]
  const edges = [
    flowEdge("xa", "x", "a"),
    flowEdge("ab", "a", "b", { arrowheads: { start: "arrow", end: "triangle" } }),
    // Drawn b → c, but the only arrow is at b: the request goes c → b.
    flowEdge("bc", "b", "c", { arrowheads: { start: "arrow", end: "none" } }),
  ]
  const flows = computeFlows(nodes, edges)
  assert.deepEqual(flows.map((flow) => flow.id), ["x", "c"])
  const ab = flows[0].steps.find((step) => step.edgeId === "ab")
  assert.deepEqual([ab?.source, ab?.target, ab?.twoWay, ab?.reversed], ["a", "b", true, false])
  assert.ok(!flows[0].steps.some((step) => step.edgeId === "bc"), "bc does not leave b")
  const back = flows[1].steps[0]
  assert.deepEqual([back.edgeId, back.source, back.target, back.reversed, back.twoWay], ["bc", "c", "b", true, false])
  // From c the two-way connection is travelled from b to a.
  assert.deepEqual(flows[1].steps.map((step) => [step.source, step.target]), [["c", "b"], ["b", "a"]])
  assert.equal(flows[1].steps[1].reversed, true)
})

check("flows: at most 40 steps, the rest counted", () => {
  const count = MAX_FLOW_STEPS + 5
  const nodes = Array.from({ length: count + 1 }, (_, index) =>
    flowNode(`n${index}`, index * 200, 0, index === 0 ? { kind: "web-app" } : {}),
  )
  const edges = Array.from({ length: count }, (_, index) => flowEdge(`e${index}`, `n${index}`, `n${index + 1}`))
  const [flow] = computeFlows(nodes, edges)
  assert.equal(flow.steps.length, MAX_FLOW_STEPS)
  assert.equal(flow.remaining, 5)
  assert.equal(flow.componentIds.length, MAX_FLOW_STEPS + 1)
})

check("flows: zones, notes and text never take part; components in zones play at their place", () => {
  const zone = {
    id: "zone",
    type: "canvasZone",
    position: { x: 1000, y: 0 },
    width: 400,
    height: 300,
    data: { label: "VPC", zoneKind: "vpc", color: "teal" },
  } as unknown as FlowNode
  const note = { id: "note", type: "canvasNote", position: { x: 0, y: 0 }, data: { text: "hi", tone: "info" } } as unknown as FlowNode
  // Relative position 10: absolutely right of "outside" (x 500).
  const inside = { ...flowNode("inside", 10, 10, { kind: "web-app" }), parentId: "zone" }
  const nodes = [zone, note, inside, flowNode("outside", 500, 0, { kind: "web-app" }), flowNode("api", 800, 400)]
  const edges = [
    flowEdge("e1", "inside", "api"),
    flowEdge("e2", "outside", "api"),
    flowEdge("toNote", "api", "note"),
    flowEdge("toZone", "api", "zone"),
  ]
  const flows = computeFlows(nodes, edges)
  assert.deepEqual(flows.map((flow) => flow.id), ["outside", "inside"])
  for (const flow of flows) {
    assert.ok(flow.steps.every((step) => step.edgeId === "e1" || step.edgeId === "e2"))
  }
})

check("flows: every template plays every reachable connection once; URL shortener from Browser", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const messages of [enMessages, frMessages] as MessageTree[]) {
      const { nodes, edges } = localizeTemplate(template, templateText(messages, template))
      const flows = computeFlows(nodes, edges)
      assert.ok(flows.length > 0, `${template.id}: no flow`)
      for (const flow of flows) {
        const played = flow.steps.map((step) => step.edgeId)
        assert.equal(new Set(played).size, played.length, `${template.id}: a connection plays twice`)
        assert.equal(flow.remaining, 0, `${template.id}: over the step limit`)
        assert.deepEqual(new Set(played), reachableEdges(flow.id, edges), `${template.id} from ${flow.id}: skipped`)
        // At each component, sync before async.
        const order = ["sync", "stream", "async", "replication", "dependency"]
        const bySource = new Map<string, number[]>()
        for (const step of flow.steps) {
          const ranks = bySource.get(step.source) ?? []
          ranks.push(order.indexOf(step.flow ?? "sync"))
          bySource.set(step.source, ranks)
        }
        for (const [source, ranks] of bySource) {
          assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), `${template.id}: order at ${source}`)
        }
      }
    }
  }
  const url = CANVAS_TEMPLATES.find((template) => template.id === "url-shortener")
  assert.ok(url)
  const urlFlows = computeFlows(url.nodes, url.edges)
  assert.equal(urlFlows.length, 1)
  assert.equal(urlFlows[0].id, "browser")
  assert.equal(urlFlows[0].steps.length, url.edges.length, "every connection from Browser")
  assert.ok(urlFlows[0].steps.every((step) => step.action && step.protocol && step.flow))
  const chat = CANVAS_TEMPLATES.find((template) => template.id === "realtime-chat")
  assert.ok(chat)
  assert.equal(computeFlows(chat.nodes, chat.edges).length, 2, "two clients, two flows")
})

check("flow timing: 1.4 s a step at 1×, two-way 2.3 s, +2 s to read a scenario hop; video timeline (3 s title, 4 s end, 1.8 s between chapters, GIF 60 s, MP4 180 s, 0.5×); file names", () => {
  assert.equal(stepDurationMs({ twoWay: false }), 1400)
  assert.equal(stepDurationMs({ twoWay: true }), 2300)
  assert.equal(STEP_TRAVEL_MS, 900)
  const motion = { reversed: false, twoWay: false }
  assert.equal(packetProgress(motion, 0), 0)
  assert.equal(packetProgress(motion, 900), 1)
  assert.equal(packetProgress({ ...motion, reversed: true }, 900), 0)
  assert.equal(packetProgress({ ...motion, twoWay: true }, 1800), 0, "back where it started")
  assert.deepEqual([STORY_TITLE_SECONDS, STORY_END_SECONDS, STORY_INTERLUDE_SECONDS], [3, 4, 1.8])
  assert.deepEqual(MAX_VIDEO_SECONDS, { mp4: 180, gif: 60 })
  const steps = Array.from({ length: 40 }, () => ({ chapter: 0, durationMs: 1400 }))
  const gif = storyTimeline({ steps }, 1, MAX_VIDEO_SECONDS.gif)
  assert.ok(gif.total <= 60 + 1e-9)
  assert.equal(gif.steps.length, 37, "(60 − 3 − 4) / 1.4")
  assert.equal(gif.cut, 3)
  assert.equal(gif.steps[0].start, 3, "after the 3 s title card")
  assert.equal(gif.end.end, gif.total)
  const fast = storyTimeline({ steps }, 2, MAX_VIDEO_SECONDS.mp4)
  assert.equal(fast.cut, 0)
  assert.ok(Math.abs(fast.total - (3 + 40 * 0.7 + 4)) < 1e-9, "the title and end are not sped up")
  assert.deepEqual([...VIDEO_SPEEDS], [0.5, 1, 1.5, 2])
  assert.equal(stepDurationMs({ twoWay: false, readMs: SCENARIO_READ_MS }), 3400)
  const hops = Array.from({ length: 10 }, () => ({ chapter: 0, durationMs: stepDurationMs({ twoWay: false, readMs: SCENARIO_READ_MS }) }))
  const slow = storyTimeline({ steps: hops }, 0.5, MAX_VIDEO_SECONDS.mp4)
  assert.equal(slow.cut, 0, "a 10-hop scenario fits at 0.5×")
  assert.ok(Math.abs(slow.total - (3 + 10 * 6.8 + 4)) < 1e-9)
  assert.ok(Math.abs(slow.steps[1].start - slow.steps[0].start - 6.8) < 1e-9)
  // Two chapters: a card between them, not sped up.
  const chapters = [...hops.slice(0, 8), ...hops.slice(0, 8).map((hop) => ({ ...hop, chapter: 1 }))]
  const story = storyTimeline({ steps: chapters }, 1, MAX_VIDEO_SECONDS.mp4)
  assert.equal(story.interludes.length, 1)
  assert.equal(story.interludes[0].chapter, 1)
  assert.ok(Math.abs(story.interludes[0].start - (3 + 8 * 3.4)) < 1e-9)
  assert.equal(story.steps[8].start, story.interludes[0].end)
  assert.ok(Math.abs(story.total - (3 + 16 * 3.4 + 1.8 + 4)) < 1e-9)
  // Cut in the first chapter: no card for a chapter that is not shown.
  const short = storyTimeline({ steps: chapters }, 1, 3 + 4 + 3 * 3.4 + 0.01)
  assert.equal(short.steps.length, 3)
  assert.equal(short.interludes.length, 0)
  assert.equal(short.cut, 13)
  const gifMs = Array.from({ length: 300 }, (_, frame) => gifDelayMs(frame, 15)).reduce((a, b) => a + b, 0)
  assert.equal(gifMs, 20000, "GIF delays add up to the real time at 15 fps")
  const date = new Date(2026, 11, 7)
  assert.equal(videoFileName("URL shortener", "From Browser", "mp4", date), "url-shortener-from-browser-2026-12-07.mp4")
  assert.equal(videoFileName("Réseau éphémère", "Depuis Navigateur", "gif", date), "reseau-ephemere-depuis-navigateur-2026-12-07.gif")
  assert.equal(videoFileName("!!!", "", "gif", date), "canvas-flow-2026-12-07.gif")
  assert.equal(flowSlug("From Web app"), "from-web-app")
  assert.ok(matchesShortcut({ key: "p", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }, "play"))
  assert.ok(!matchesShortcut({ key: "p", metaKey: false, ctrlKey: true, shiftKey: false, altKey: false }, "play"))
})

// Lesson mode (spec 47a)

function messageAt(messages: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>(
    (value, key) => (value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined),
    messages,
  )
}

check("every template has a lesson that adds each element exactly once", () => {
  assert.equal(TEMPLATE_LESSONS.length, CANVAS_TEMPLATES.length)
  for (const template of CANVAS_TEMPLATES) {
    const lesson = TEMPLATE_LESSONS.find((item) => item.templateId === template.id)
    assert.ok(lesson, `${template.id} has no lesson`)
    const { steps } = lesson
    assert.ok(steps.length >= MIN_LESSON_STEPS && steps.length <= MAX_LESSON_STEPS, `${template.id}: ${steps.length} steps`)
    assert.equal(steps[0].tag, "brief", `${template.id} starts with the brief`)
    assert.equal(steps.at(-1)?.tag, "recap", `${template.id} ends with the recap`)
    assert.equal(steps.filter((step) => step.tag === "recap").length, 1)
    assert.equal(new Set(steps.map((step) => step.id)).size, steps.length, `${template.id}: step IDs are unique`)
    assert.ok(steps.every((step) => step.id !== ADDITIONS_STEP_ID))
    assert.ok(
      lesson.metrics.length >= MIN_LESSON_METRICS && lesson.metrics.length <= MAX_LESSON_METRICS,
      `${template.id}: ${lesson.metrics.length} metrics`,
    )
    const added = steps.flatMap((step) => step.adds)
    assert.equal(new Set(added).size, added.length, `${template.id}: an element is added twice`)
    assert.deepEqual(
      [...added].sort(),
      template.nodes.map((node) => node.id).sort(),
      `${template.id}: every element appears in one step`,
    )
    const edgeIds = new Set(template.edges.map((edge) => edge.id))
    for (const step of steps) {
      for (const id of [...(step.connections ?? []), ...(step.path ?? [])]) {
        assert.ok(edgeIds.has(id), `${template.id}.${step.id}: no connection ${id}`)
      }
      for (const metric of step.metrics ?? []) {
        assert.ok(lesson.metrics.includes(metric), `${template.id}.${step.id}: unknown metric ${metric}`)
      }
    }
    for (const metric of lesson.metrics) {
      assert.ok(steps.some((step) => step.metrics?.includes(metric)), `${template.id}: ${metric} never set`)
    }
    // Zones may come after what they hold: the network step draws the VPC around parts already there.
  }
})

check("every lesson text exists in English and French", () => {
  for (const messages of [enMessages, frMessages]) {
    for (const lesson of TEMPLATE_LESSONS) {
      const base = `lessons.${lesson.messageKey}`
      for (const metric of lesson.metrics) {
        assert.equal(typeof messageAt(messages, `${base}.metrics.${metric}`), "string", `${base}.metrics.${metric}`)
      }
      for (const step of lesson.steps) {
        const key = `${base}.steps.${step.id}`
        const needed = ["name", "title", "body"]
        if (step.keyIdea) needed.push("keyIdea")
        if (step.watchOut) needed.push("watchOut")
        if (step.card) needed.push("cardTitle", "card")
        for (const metric of step.metrics ?? []) needed.push(`metrics.${metric}`)
        for (const field of needed) {
          const value = messageAt(messages, `${key}.${field}`)
          assert.ok(typeof value === "string" && value.trim().length > 0, `${key}.${field}`)
        }
        if (step.card) {
          const lines = (messageAt(messages, `${key}.card`) as string).split("\n")
          assert.ok(lines.length <= MAX_CARD_LINES, `${key}.card has ${lines.length} lines`)
        }
      }
    }
    for (const kind of COMPONENT_KINDS) {
      assert.equal(typeof messageAt(messages, `canvas.components.roles.${kind}`), "string", `role of ${kind}`)
    }
  }
})

check("a lesson finds its template by import prefix, whatever was deleted or added", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === TEMPLATE_LESSONS[0].templateId)!
  const def = TEMPLATE_LESSONS[0]
  const copy = instantiateTemplate(template)
  const [lesson] = findLessons(copy.nodes, copy.edges)
  assert.ok(lesson)
  assert.equal(lesson.def, def)
  assert.equal(lesson.steps.length, def.steps.length, "no additions, nothing skipped")
  const all = lesson.steps.flatMap((step) => [...step.nodes, ...step.edges])
  assert.equal(new Set(all).size, all.length, "each element appears once")
  assert.equal(all.length, copy.nodes.length + copy.edges.length, "and all of them")
  // An edge appears once both its ends are shown.
  lesson.steps.forEach((step, index) => {
    const frame = lessonFrameAt(lesson, index)
    for (const edgeId of step.edges) {
      const edge = copy.edges.find((item) => item.id === edgeId)!
      assert.ok(frame.shown.has(edge.source) && frame.shown.has(edge.target), edgeId)
    }
  })
  assert.deepEqual([...learnedAt(lesson, lesson.steps.length - 1)].sort(), [1, 2, 3])

  // Nothing to learn from plain canvases or half-deleted imports.
  assert.equal(findLessons([{ id: "a" }, { id: "b" }], [{ id: "e", source: "a", target: "b" }]).length, 0)
  const components = copy.nodes.filter((node) => node.type === CANVAS_NODE_TYPE)
  const kept = Math.ceil(components.length / 2) - 1
  const removed = new Set(components.slice(kept).map((node) => node.id))
  assert.equal(findLessons(copy.nodes.filter((node) => !removed.has(node.id)), copy.edges).length, 0)

  // A step whose only element was deleted is skipped.
  const lone = def.steps.find((step) => step.adds.length === 1 && !step.connections?.length)
  if (lone) {
    const gone = copy.nodes.find((node) => node.id.endsWith(`-${lone.adds[0]}`))!
    const without = findLessons(
      copy.nodes.filter((node) => node.id !== gone.id),
      copy.edges.filter((edge) => edge.source !== gone.id && edge.target !== gone.id),
    )[0]
    assert.ok(without && !without.steps.some((step) => step.id === lone.id), `${lone.id} skipped`)
  }

  // Additions: linked or inside a lesson zone; others stay hidden.
  const anchor = components[0]
  const zone = copy.nodes.find((node) => node.type === CANVAS_ZONE_TYPE)
  const extra = [
    { id: "mine-linked" },
    { id: "mine-alone" },
    ...(zone ? [{ id: "mine-zoned", parentId: zone.id }] : []),
  ]
  const withExtra = findLessons(
    [...copy.nodes, ...extra],
    [...copy.edges, { id: "mine-edge", source: anchor.id, target: "mine-linked" }],
  )[0]
  const additions = withExtra.steps.find((step) => step.id === ADDITIONS_STEP_ID)
  assert.ok(additions)
  assert.equal(withExtra.steps.at(-1)?.tag, "recap", "additions come before the recap")
  assert.deepEqual(additions.nodes.sort(), (zone ? ["mine-linked", "mine-zoned"] : ["mine-linked"]).sort())
  assert.ok(additions.edges.includes("mine-edge"))
  assert.ok(!withExtra.steps.some((step) => step.nodes.includes("mine-alone")))

  // Two imports, two lessons; neither claims the other's elements.
  const other = instantiateTemplate(template)
  const second = CANVAS_TEMPLATES.find((item) => item.id === TEMPLATE_LESSONS[1].templateId)!
  const third = instantiateTemplate(second)
  const link = { id: "cross", source: copy.nodes[0].id, target: third.nodes[0].id }
  const many = findLessons(
    [...copy.nodes, ...other.nodes, ...third.nodes],
    [...copy.edges, ...other.edges, ...third.edges, link],
  )
  assert.equal(many.length, 3)
  assert.deepEqual(many.filter((item) => item.def === def).map((item) => [item.ordinal, item.ofTemplate]), [[1, 2], [2, 2]])
  assert.ok(many.every((item) => !item.steps.some((step) => step.id === ADDITIONS_STEP_ID)))
})

check("metrics keep their last value and strike the one a step changed", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === TEMPLATE_LESSONS[0].templateId)!
  const copy = instantiateTemplate(template)
  const [lesson] = findLessons(copy.nodes, copy.edges)
  for (const metric of lesson.def.metrics) {
    let last: string | null = null
    lesson.steps.forEach((step, index) => {
      const at = metricAt(lesson, index, metric)
      const sets = step.def?.metrics?.includes(metric) ?? false
      assert.equal(at.changed, sets)
      assert.equal(at.previousStepId, sets ? last : null)
      if (sets) last = step.id
      assert.equal(at.stepId, last)
    })
  }
})

check("the request path shows only what it has reached", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === TEMPLATE_LESSONS[0].templateId)!
  const { nodes, edges } = instantiateTemplate(template)
  const [flow] = computeFlows(nodes, edges)
  assert.ok(flow && flow.steps.length > 1)
  const session = { kind: "path" as const, nodes, edges, flows: [flow], lessons: [] }
  const frames = flow.steps.map((step, stepIndex) =>
    playHighlightOf({ session, flow, step, stepIndex, replayCount: 0 } as unknown as PlayMode)!,
  )
  frames.forEach((frame, index) => {
    const step = flow.steps[index]
    assert.ok(frame.shown.has(step.source) && frame.shown.has(step.target) && frame.shown.has(step.edgeId))
    assert.ok(frame.fresh.has(step.edgeId))
    for (const later of flow.steps.slice(index + 1)) {
      assert.ok(!frame.shown.has(later.edgeId), `${later.edgeId} hidden at step ${index + 1}`)
    }
    if (index > 0) {
      const before = frames[index - 1]
      for (const id of before.shown) assert.ok(frame.shown.has(id), "nothing disappears going forward")
      for (const id of frame.fresh) assert.ok(!before.shown.has(id), "fresh means new")
    }
  })
  const reached = new Set(flow.steps.flatMap((step) => [step.source, step.target]))
  const unreached = nodes.filter((node) => node.type === CANVAS_NODE_TYPE && !reached.has(node.id))
  for (const node of unreached) assert.ok(!frames.at(-1)!.shown.has(node.id), `${node.id} never shown`)
  assert.ok(matchesShortcut({ key: "l", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }, "lesson"))
})

// Concrete requests (spec 47b)

check("every template has scenarios whose hops chain through its connections", () => {
  assert.equal(TEMPLATE_SCENARIOS.length, CANVAS_TEMPLATES.length)
  for (const template of CANVAS_TEMPLATES) {
    const source = TEMPLATE_SCENARIOS.find((item) => item.templateId === template.id)
    assert.ok(source, `${template.id} has no scenario`)
    assert.ok(source.scenarios.length >= 1 && source.scenarios.length <= 2)
    const edges = new Map(template.edges.map((edge) => [edge.id, edge]))
    for (const scenario of source.scenarios) {
      const { hops } = scenario
      assert.ok(hops.length >= MIN_SCENARIO_HOPS && hops.length <= MAX_SCENARIO_HOPS, `${scenario.id}: ${hops.length} hops`)
      const reached = new Set<string>()
      hops.forEach((hop, index) => {
        const edge = edges.get(hop.edge)
        assert.ok(edge, `${template.id}.${scenario.id}: no connection ${hop.edge}`)
        const from = hop.back ? edge.target : edge.source
        const to = hop.back ? edge.source : edge.target
        if (index > 0) assert.ok(reached.has(from), `${template.id}.${scenario.id} hop ${index + 1} starts at ${from}, not reached yet`)
        reached.add(from)
        reached.add(to)
      })
    }
  }
})

check("every scenario text and role exists in English and French", () => {
  for (const messages of [enMessages, frMessages]) {
    for (const source of TEMPLATE_SCENARIOS) {
      const base = `scenarios.${source.messageKey}`
      const template = CANVAS_TEMPLATES.find((item) => item.id === source.templateId)!
      const reached = new Set<string>()
      for (const scenario of source.scenarios) {
        const name = messageAt(messages, `${base}.${scenario.id}.name`)
        assert.ok(typeof name === "string" && name.length > 0, `${base}.${scenario.id}.name`)
        scenario.hops.forEach((hop, index) => {
          for (const field of ["message", "explain"]) {
            const value = messageAt(messages, `${base}.${scenario.id}.hops.${index + 1}.${field}`)
            // A message may have one variant per store dialect (spec 51).
            if (field === "message" && typeof value === "object" && value !== null) {
              assert.deepEqual(Object.keys(value).sort(), [...STORE_DIALECTS].sort(), `${base}.${scenario.id}.hops.${index + 1}`)
              assert.ok(Object.values(value).every((text) => typeof text === "string" && text.trim() !== ""))
              continue
            }
            assert.ok(typeof value === "string" && value.trim().length > 0, `${base}.${scenario.id}.hops.${index + 1}.${field}`)
          }
          const edge = template.edges.find((item) => item.id === hop.edge)!
          reached.add(edge.source)
          reached.add(edge.target)
        })
        assert.equal(messageAt(messages, `${base}.${scenario.id}.hops.${scenario.hops.length + 1}`), undefined, "no extra hop text")
      }
      for (const id of reached) {
        assert.equal(typeof messageAt(messages, `${base}.roles.${id}`), "string", `${base}.roles.${id}`)
      }
    }
  }
})

check("scenarios come first on an import, and drop when a hop's connection is deleted", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === "url-shortener")!
  const { nodes, edges } = instantiateTemplate(template)
  const flows = playableFlows(nodes, edges)
  assert.deepEqual(flows.map((flow) => flow.scenario?.scenarioId), ["createLink", "openLink"], "writing first, no computed flow from a template")
  const open = flows[1]
  assert.equal(open.entryId, nodes.find((node) => node.id.endsWith("-browser"))!.id)
  assert.ok(open.steps.every((step) => step.readMs === SCENARIO_READ_MS))
  const back = open.steps.find((step) => step.back)!
  const edge = edges.find((item) => item.id === back.edgeId)!
  assert.equal(back.source, edge.target, "a response travels its connection back")
  assert.ok(back.reversed)
  assert.equal(open.scenario?.locals[back.target], edge.source.split("-").at(-1))
  // A deleted connection drops the scenarios that travel it.
  const cache = edges.find((item) => item.id.endsWith("redirectApi->urlCache"))!
  const without = findScenarioFlows(nodes, edges.filter((item) => item !== cache))
  assert.deepEqual(without.map((flow) => flow.scenario?.scenarioId), ["createLink"])
  // A user's own diagram next to it keeps its computed flow.
  const own = [
    { id: "a", type: CANVAS_NODE_TYPE, position: { x: 0, y: 2000 }, data: { label: "Client", kind: "web-app" } },
    { id: "b", type: CANVAS_NODE_TYPE, position: { x: 300, y: 2000 }, data: { label: "API", kind: "service" } },
  ] as unknown as typeof nodes
  const mixed = playableFlows([...nodes, ...own], [...edges, { id: "ab", source: "a", target: "b", data: { label: "calls" } } as (typeof edges)[number]])
  assert.equal(mixed.length, 3)
  assert.equal(mixed[2].entryId, "a")
  // Two imports, unique flow IDs.
  const second = instantiateTemplate(template)
  const twice = playableFlows([...nodes, ...second.nodes], [...edges, ...second.edges])
  assert.equal(new Set(twice.map((flow) => flow.id)).size, 4)
})

// Story videos (spec 47c)

check("one person per two-scenario template: both scenario names name them, in English and French", () => {
  for (const messages of [enMessages, frMessages]) {
    for (const source of TEMPLATE_SCENARIOS) {
      if (source.scenarios.length < 2) continue
      const people = source.scenarios.map(
        (scenario) => new Set(String(messageAt(messages, `scenarios.${source.messageKey}.${scenario.id}.name`)).match(/\p{Lu}\p{Ll}+/gu) ?? []),
      )
      const shared = [...people[0]].filter((name) => people.slice(1).every((other) => other.has(name)))
      assert.ok(shared.length > 0, `${source.messageKey}: one person in every scenario name`)
    }
  }
})

check("a story: the scenarios of an import as chapters, writing first; what is reached stays shown; zones come with their members", () => {
  const template = CANVAS_TEMPLATES.find((item) => item.id === "url-shortener")!
  const { nodes, edges } = instantiateTemplate(template)
  const flows = playableFlows(nodes, edges)
  const lessons = findLessons(nodes, edges)
  const sources = exportSources(flows, lessons)
  assert.deepEqual(sources.map((source) => source.kind), ["story", "lesson"], "stories first, then lessons; no computed path")
  const [story] = sources
  assert.ok(story.kind === "story")
  assert.deepEqual(story.flows.map((flow) => flow.scenario?.scenarioId), ["createLink", "openLink"])
  assert.ok(flows.every((flow) => exportIdOfFlow(flow) === story.id), "play mode opens the export on its story")
  const parentOf = new Map(nodes.map((node) => [node.id, node.parentId]))
  const built = storyFromFlows("story", story.flows, parentOf)
  assert.equal(built.chapters.length, 2)
  assert.equal(built.chapters[1].first, story.flows[0].steps.length)
  assert.equal(built.steps.length, story.flows[0].steps.length + story.flows[1].steps.length)
  built.steps.forEach((step, index) => {
    const shown = new Set(step.shown)
    const before = new Set(index > 0 ? built.steps[index - 1].shown : [])
    for (const id of before) assert.ok(shown.has(id), `step ${index + 1}: ${id} stays shown`)
    for (const id of step.fresh) assert.ok(!before.has(id) && shown.has(id), "fresh means new")
    assert.equal(step.active.length, 1)
    assert.ok(shown.has(step.active[0].edgeId))
    assert.equal(step.loop, false)
    for (const id of step.lit) {
      let parent = parentOf.get(id)
      while (parent) {
        assert.ok(shown.has(parent), `${id}'s zone is shown`)
        parent = parentOf.get(parent)
      }
    }
  })
  const second = built.steps[built.chapters[1].first]
  assert.ok(!second.fresh.includes(story.flows[1].entryId), "the same person starts chapter 2: Browser is already there")
  // Two imports, two stories; a deleted connection drops its chapter.
  const other = instantiateTemplate(template)
  const twice = exportSources(playableFlows([...nodes, ...other.nodes], [...edges, ...other.edges]), [])
  assert.equal(twice.filter((source) => source.kind === "story").length, 2)
  const cache = edges.find((item) => item.id.endsWith("redirectApi->urlCache"))!
  const fewer = exportSources(playableFlows(nodes, edges.filter((item) => item !== cache)), [])
  assert.ok(fewer[0].kind === "story" && fewer[0].flows.length === 1)
})

check("a lesson story: its frames, reading times from 4 s to 10 s, and a packet looping on the route", () => {
  assert.equal(lessonReadMs(0), LESSON_MIN_MS)
  assert.equal(lessonReadMs(20), 4600)
  assert.equal(lessonReadMs(500), LESSON_MAX_MS)
  const template = CANVAS_TEMPLATES.find((item) => item.id === "url-shortener")!
  const { nodes, edges } = instantiateTemplate(template)
  const [lesson] = findLessons(nodes, edges)
  const readMs = lesson.steps.map((_, index) => 4000 + index * 100)
  const built = storyFromLesson(lesson, readMs, () => "replication")
  assert.equal(built.kind, "lesson")
  assert.equal(built.steps.length, lesson.steps.length)
  built.steps.forEach((step, index) => {
    const frame = lessonFrameAt(lesson, index)
    assert.deepEqual(new Set(step.shown), frame.shown)
    assert.deepEqual(new Set(step.fresh), frame.fresh)
    assert.equal(step.durationMs, readMs[index])
    assert.deepEqual(step.active.map((packet) => packet.edgeId), lesson.steps[index].path)
    assert.ok(step.loop && step.active.every((packet) => packet.packets === 2))
  })
  const routed = built.steps.find((step) => step.active.length > 1)!
  assert.ok(routed, "some step lights a route")
  assert.equal(loopPeriodMs(routed), routed.active.length * STEP_TRAVEL_MS + 500)
  const timeline = storyTimeline(built, 1, MAX_VIDEO_SECONDS.mp4)
  assert.equal(timeline.interludes.length, 0)
  assert.equal(timeline.cut, 0)
})

// Spec 38a: connection labels never tangle with the arrows.

/** A label of `width` × 22 (pill only) or × 42 (pill, gap and note). */
function labelOf(id: string, path: string, width: number, withNote = false): LabelInput {
  return { id, path, width, height: withNote ? 42 : 22, pillHeight: 22 }
}

check("label layout: each routing's path turns into points", () => {
  const ends = { sourceX: 0, sourceY: 0, targetX: 200, targetY: 100, sourcePosition: Position.Right, targetPosition: Position.Left }
  const [elbow] = getSmoothStepPath({ ...ends, borderRadius: 10 })
  const elbowPoints = pathPoints(elbow)
  assert.deepEqual(elbowPoints[0], { x: 0, y: 0 })
  assert.deepEqual(elbowPoints.at(-1), { x: 200, y: 100 })
  // Two flat runs and one steep run, joined by rounded corners.
  assert.ok(
    elbowPoints.some((point, index) => index > 0 && point.x === 100 && elbowPoints[index - 1].x === 100 && point.y - elbowPoints[index - 1].y >= 80),
    "the vertical trunk",
  )
  const [curved] = getBezierPath(ends)
  const curvedPoints = pathPoints(curved)
  assert.ok(curvedPoints.length > 20, "a curve is sampled")
  assert.deepEqual(curvedPoints.at(-1), { x: 200, y: 100 })
  const [straight] = getStraightPath(ends)
  assert.deepEqual(pathPoints(straight), [{ x: 0, y: 0 }, { x: 200, y: 100 }])
})

check("label layout: a horizontal stretch that fits takes the label on the line", () => {
  const placed = placeLabels([labelOf("a", "M 0,0L 400,0", 120)], [])
  const a = placed.get("a")!
  assert.equal(a.place, 1)
  assert.equal(a.y, 0)
  assert.ok(a.x - 60 >= 12 && a.x + 60 <= 400 - 12, "clear of both ends")
  assert.equal(a.crowded, false)
})

check("label layout: on a vertical trunk the label goes beside it, never across", () => {
  const [path] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 60, targetY: 300, sourcePosition: Position.Right, targetPosition: Position.Left, borderRadius: 10 })
  const label = labelOf("a", path, 140)
  const a = placeLabels([label], [])
  const placed = a.get("a")!
  assert.equal(placed.place, 2)
  const box = labelBox(label, placed)
  // The trunk is at x = 30: the label is wholly on one side of it.
  assert.ok(box.x >= 30 + 8 - 0.01 || box.x + box.width <= 30 - 8 + 0.01, JSON.stringify(box))
})

check("label layout: two connections on one trunk get two labels apart", () => {
  const [one] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 400, targetY: -160, sourcePosition: Position.Right, targetPosition: Position.Left, borderRadius: 10 })
  const [two] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 400, targetY: 160, sourcePosition: Position.Right, targetPosition: Position.Left, borderRadius: 10 })
  const labels = [labelOf("one", one, 150), labelOf("two", two, 150, true)]
  const placed = placeLabels(labels, [])
  const boxes = labels.map((label) => labelBox(label, placed.get(label.id)!))
  assert.equal(boxesOverlap(asNodeBox(boxes[0]), asNodeBox(boxes[1])), false, JSON.stringify(boxes))
  for (const label of labels) assert.ok(placed.get(label.id)!.place <= 2, label.id)
})

check("label layout: a short connection never puts its label over its ends", () => {
  const source = { x: -160, y: -40, width: 160, height: 80 }
  const target = { x: 60, y: -40, width: 160, height: 80 }
  const label = labelOf("a", "M 5,0L 55,0", 150)
  const placed = placeLabels([label], [source, target]).get("a")!
  const box = labelBox(label, placed)
  assert.equal(placed.place, 3)
  assert.ok(!boxesOverlap(asNodeBox(box), asNodeBox(source)) && !boxesOverlap(asNodeBox(box), asNodeBox(target)), JSON.stringify(box))
})

check("label layout: the same input gives the same placement, in any order", () => {
  const labels = [
    labelOf("b", "M 0,0L 300,0", 140),
    labelOf("a", "M 0,40L 300,40", 140),
    labelOf("c", "M 150,-100L 150,200", 100, true),
  ]
  const forward = placeLabels(labels, [{ x: 100, y: 60, width: 80, height: 80 }])
  const backward = placeLabels([...labels].reverse(), [{ x: 100, y: 60, width: 80, height: 80 }])
  assert.deepEqual([...forward.entries()].sort(), [...backward.entries()].sort())
  // The selected connection is placed first and keeps the best spot.
  const selected = placeLabels(
    [labelOf("wide", "M 0,0L 300,0", 200), { ...labelOf("narrow", "M 0,0L 300,0", 100), first: true }],
    [],
  )
  assert.equal(selected.get("narrow")!.y, 0)
  assert.notEqual(selected.get("wide")!.y, 0)
})

check("every template: labels on or beside their line, over nothing, no line behind a component", () => {
  for (const template of CANVAS_TEMPLATES) {
    for (const [locale, messages] of LOCALES) {
      const diagram = localizeTemplate(template, templateText(messages, template))
      const nodes = withLayoutSizes(diagram.nodes)
      const byId = new Map(nodes.map((node) => [node.id, node]))
      const absolute = (node: CanvasNode2): { x: number; y: number } => {
        const parent = node.parentId ? byId.get(node.parentId) : undefined
        const origin = parent ? absolute(parent) : { x: 0, y: 0 }
        return { x: origin.x + node.position.x, y: origin.y + node.position.y }
      }
      const boxOf = (node: CanvasNode2): LayoutBox => ({ ...absolute(node), width: node.width ?? 0, height: node.height ?? 0 })
      const obstacles = nodes.map((node) =>
        isZoneNode(node) ? zoneTitleBox(boxOf(node), node.data.label) : boxOf(node),
      )
      const layout = templateLayout(nodes, diagram.edges, absolute)
      const labels = diagram.edges.map((edge) => {
        const geometry = layout.get(edge.id)
        assert.ok(geometry, `${locale} ${template.id} ${edge.id} has no layout`)
        const path = geometry.path
        // Counted at the widest the pill can be: the fonts vary.
        const protocol = edge.data?.protocol ? edgeProtocolName(edge.data.protocol) : ""
        const action = edge.data?.label ?? ""
        const pill = protocol || action ? EDGE_LABEL_MAX_WIDTH : 0
        const note = edge.data?.note ? 16 + edge.data.note.length * 5.7 : 0
        const where = `${locale} ${template.id} ${edge.id}`
        const points = geometry.points
        for (const node of nodes) {
          if (node.id === edge.source || node.id === edge.target) continue
          const box = isZoneNode(node) ? zoneTitleBox(boxOf(node), node.data.label) : boxOf(node)
          const inner = { x: box.x + 2, y: box.y + 2, width: box.width - 4, height: box.height - 4 }
          assert.ok(!points.some((point, index) => index > 0 && segmentHitsBox(points[index - 1], point, inner)), `${where} passes behind ${node.id}`)
        }
        return { id: edge.id, path, width: Math.max(pill, Math.min(note, EDGE_LABEL_MAX_WIDTH)), height: note ? 42 : 22, pillHeight: 22 }
      })
      const placed = placeLabels(labels, obstacles)
      for (const label of labels) {
        const where = `${locale} ${template.id} ${label.id}`
        const placement = placed.get(label.id)
        assert.ok(placement && placement.place <= 2, `${where} is at place ${placement?.place}`)
        const box = asNodeBox(labelBox(label, placement))
        assert.ok(!obstacles.some((obstacle) => boxesOverlap(box, asNodeBox(obstacle))), `${where} covers something`)
      }
    }
  }
})

// ---------------------------------------------------------------------------
// Connections like Excalidraw (spec 50)

function geoNode(id: string, x: number, y: number, width = 100, height = 80, outline: GeometryNode["outline"] = "rect"): GeometryNode {
  return { id, box: { x, y, width, height }, outline, obstacle: true }
}

function geoEdge(id: string, source: string, target: string, extra: Partial<GeometryEdge> = {}): GeometryEdge {
  return { id, source, target, routing: "elbow", headAtSource: false, headAtTarget: true, ...extra }
}

/** The x of every vertical inner segment of a polyline. */
function verticalsOf(points: readonly { x: number; y: number }[]): number[] {
  const out: number[] = []
  for (let index = 2; index < points.length - 1; index += 1) {
    const [a, b] = [points[index - 1], points[index]]
    if (Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) > 0.01) out.push(a.x)
  }
  return out
}

check("spec 50 anchors: projected onto each outline, snapped at 25 / 50 / 75%, automatic in the middle", () => {
  const box = { x: 0, y: 0, width: 200, height: 100 }
  const right = outlinePoint("rect", box, "right", 0.5)
  assert.deepEqual(right, { x: 200, y: 50 })
  for (const at of [0.2, 0.35, 0.5, 0.8]) {
    // On the drawn ellipse and diamond, not the bounding box.
    const ellipse = outlinePoint("ellipse", box, "right", at)
    assert.ok(Math.abs(((ellipse.x - 100) / 100) ** 2 + ((ellipse.y - 50) / 50) ** 2 - 1) < 0.01, `ellipse ${at}`)
    const diamond = outlinePoint("diamond", box, "top", at)
    assert.ok(Math.abs(Math.abs(diamond.x - 100) / 100 + Math.abs(diamond.y - 50) / 50 - 1) < 0.01, `diamond ${at}`)
    for (const outline of ["hexagon", "pill"] as const) {
      for (const side of ["top", "right", "bottom", "left"] as const) {
        const point = outlinePoint(outline, box, side, at)
        assert.ok(point.x >= -0.01 && point.x <= 200.01 && point.y >= -0.01 && point.y <= 100.01, `${outline} ${side} ${at}`)
      }
    }
  }
  // Snapping within 6 px, Alt (free) keeps the exact spot.
  assert.deepEqual(anchorAt(box, { x: 201, y: 30 }), { side: "right", at: 0.25 })
  assert.deepEqual(anchorAt(box, { x: 201, y: 30 }, true), { side: "right", at: 0.3 })
  assert.deepEqual(anchorAt(box, { x: 104, y: -2 }), { side: "top", at: 0.5 })
  assert.deepEqual(anchorAt(box, { x: 40, y: 99 }), { side: "bottom", at: 0.2 })
  // The middle 40% makes the end automatic again.
  assert.equal(anchorAt(box, { x: 110, y: 55 }), null)
  // Dropping: on the outline band fixes, on the body or far away does not.
  assert.deepEqual(dropAnchor(box, { x: 205, y: 75 }), { side: "right", at: 0.75 })
  assert.equal(dropAnchor(box, { x: 100, y: 50 }), null)
  assert.equal(dropAnchor(box, { x: 400, y: 50 }), null)
})

check("spec 50 ends: the arrowhead gap, a fixed anchor follows a resize, a legacy handle draws at the middle", () => {
  const nodes = [geoNode("a", 0, 0), geoNode("b", 400, 0)]
  const straight = layoutEdges(nodes, [geoEdge("e", "a", "b", { routing: "straight" })]).get("e")!
  assert.deepEqual([straight.source.x, straight.source.y], [100, 40])
  assert.deepEqual([straight.target.x, straight.target.y], [400 - END_GAP, 40])
  const anchored = (height: number) =>
    layoutEdges([geoNode("a", 0, 0, 100, height), geoNode("b", 400, 0)], [
      geoEdge("e", "a", "b", { sourceAnchor: { side: "right", at: 0.25 } }),
    ]).get("e")!.source
  assert.equal(anchored(80).y, 20)
  assert.equal(anchored(160).y, 40)
  assert.ok(anchored(160).fixed)
  // An old edge (handle, no anchor) stays in the middle of that side, even with others around.
  const legacy = layoutEdges([geoNode("a", 0, 0), geoNode("b", 400, -200), geoNode("c", 400, 200)], [
    geoEdge("old", "a", "b", { sourceHandle: "right", targetHandle: "left" }),
    geoEdge("new", "a", "c"),
  ])
  assert.deepEqual([legacy.get("old")!.source.x, legacy.get("old")!.source.y], [100, 40])
  assert.deepEqual([legacy.get("old")!.target.x, legacy.get("old")!.target.y], [400 - END_GAP, -160])
})

check("spec 50 spreading: automatic ends on one side are even, ordered by their other end, and lines don't cross there", () => {
  const nodes = [geoNode("hub", 0, 0, 100, 100), geoNode("low", 400, 300), geoNode("mid", 400, 10), geoNode("high", 400, -300)]
  // Ids in another order than the targets, to check the ordering.
  const layout = layoutEdges(nodes, [geoEdge("a", "hub", "low"), geoEdge("b", "hub", "high"), geoEdge("c", "hub", "mid")])
  const at = ["b", "c", "a"].map((id) => layout.get(id)!.source)
  assert.deepEqual(at.map((end) => end.side), ["right", "right", "right"])
  assert.deepEqual(at.map((end) => end.at), [0.2, 0.5, 0.8])
  assert.deepEqual(at.map((end) => end.y), [20, 50, 80])
  // Two lines from one side no longer share a point or a first segment.
  const two = layoutEdges([geoNode("lb", 0, 0, 160, 96), geoNode("x", 400, -200), geoNode("y", 400, 200)], [
    geoEdge("one", "lb", "x"),
    geoEdge("two", "lb", "y"),
  ])
  assert.ok(Math.abs(two.get("one")!.source.y - two.get("two")!.source.y) >= 40)
})

check("spec 50 straightening: two facing ends a few pixels apart line up into a straight line", () => {
  // The checkout queue: two ends on its right, one going to a service level with it.
  const nodes = [geoNode("queue", 0, 0, 180, 80), geoNode("payment", 400, 0, 160, 80), geoNode("stock", 400, 320, 160, 80)]
  const layout = layoutEdges(nodes, [geoEdge("pay", "queue", "payment"), geoEdge("hold", "queue", "stock")])
  const pay = layout.get("pay")!
  assert.equal(pay.points.length, 2, "a straight line, no tiny step")
  assert.equal(pay.source.y, pay.target.y)
  assert.notEqual(pay.source.y, layout.get("hold")!.source.y)
  // A fixed end never moves to line up.
  const fixed = layoutEdges(nodes, [
    geoEdge("pay", "queue", "payment", { sourceAnchor: { side: "right", at: 0.25 }, targetAnchor: { side: "left", at: 0.5 } }),
  ]).get("pay")!
  assert.deepEqual([fixed.source.y, fixed.target.y], [20, 40])
})

check("spec 50 routing: elbow routes go around components, parallel corridors are pushed apart", () => {
  const blocker = geoNode("wall", 250, -60, 100, 200)
  const layout = layoutEdges([geoNode("a", 0, 0), blocker, geoNode("b", 500, 0)], [geoEdge("e", "a", "b")])
  const points = layout.get("e")!.points
  assert.ok(!points.some((point, index) => index > 0 && segmentHitsBox(points[index - 1], point, blocker.box)), "goes through the wall")
  // Two elbows whose middles would share the same vertical corridor.
  const corridor = layoutEdges(
    [geoNode("a1", 0, 0, 100, 60), geoNode("b1", 400, 300, 100, 60), geoNode("a2", 0, 100, 100, 60), geoNode("b2", 400, 400, 100, 60)],
    [geoEdge("one", "a1", "b1"), geoEdge("two", "a2", "b2")],
  )
  const [one] = verticalsOf(corridor.get("one")!.points)
  const [two] = verticalsOf(corridor.get("two")!.points)
  assert.ok(one !== undefined && two !== undefined)
  assert.ok(Math.abs(one - two) >= 10, `corridors ${one} and ${two}`)
})

check("spec 50 bends: stored relative to the ends' midpoint, kept when both components move, reset", () => {
  const at = (dx: number, dy: number, bend?: GeometryEdge["bend"]) =>
    layoutEdges([geoNode("a", dx, dy), geoNode("b", 400 + dx, 300 + dy)], [geoEdge("e", "a", "b", { bend })]).get("e")!
  const plain = at(0, 0)
  assert.ok(plain.bendHandle, "a selected elbow has a handle")
  const source = plain.source
  const target = plain.target
  const bend = bendThrough("x", source, target, { x: 330, y: 0 })
  assert.deepEqual(bend, { axis: "x", value: (330 - (source.x + target.x) / 2) })
  assert.deepEqual(verticalsOf(at(0, 0, bend).points), [330])
  // Both components move: the shape moves with them.
  assert.deepEqual(verticalsOf(at(50, 30, bend).points), [380])
  // Reset: back to the automatic route.
  assert.deepEqual(at(0, 0, undefined).points, plain.points)
  // A curve's control point, and no handle on a straight line.
  const curve = layoutEdges([geoNode("a", 0, 0), geoNode("b", 400, 300)], [
    geoEdge("e", "a", "b", { routing: "curved", bend: { axis: "xy", x: 0, y: -120 } }),
  ]).get("e")!
  assert.equal(curve.bendHandle?.axis, "xy")
  assert.ok(Math.abs(curve.bendHandle!.y - (curve.source.y + curve.target.y) / 2 + 120) < 1)
  const line = layoutEdges([geoNode("a", 0, 0), geoNode("b", 400, 300)], [geoEdge("e", "a", "b", { routing: "straight" })])
  assert.equal(line.get("e")!.bendHandle, null)
})

check("spec 50 labels: snap onto the line, float free with an offset, follow the path, are obstacles for auto labels", () => {
  const line = [{ x: 0, y: 0 }, { x: 200, y: 0 }]
  assert.deepEqual(labelPositionAt(line, { x: 60, y: 8 }), { at: 0.3, offset: { x: 0, y: 0 } })
  const free = labelPositionAt(line, { x: 100, y: 80 })
  assert.deepEqual(free, { at: 0.5, offset: { x: 0, y: 80 } })
  // The components move: the label keeps its point on the path and its offset.
  assert.deepEqual(labelPositionPoint([{ x: 50, y: 40 }, { x: 250, y: 40 }], free), { x: 150, y: 120 })
  // A placed label stays and pushes an automatic one off its spot.
  const auto = labelOf("auto", "M 0,0L 300,0", 100)
  const alone = placeLabelsAround([auto], [], []).get("auto")!
  const placed = placeLabelsAround([auto], [{ id: "mine", x: alone.x, y: alone.y, width: 100, height: 22, pillHeight: 22 }], [])
  assert.deepEqual(placed.get("mine"), { x: alone.x, y: alone.y, place: 1, crowded: false })
  const moved = placed.get("auto")!
  assert.ok(moved.x !== alone.x || moved.y !== alone.y, "the auto label moved out of the way")
})

check("spec 50 reverse: anchors swap and the label stays at the same spot", () => {
  const reversed = reversedEdgeData({
    label: "x",
    sourceAnchor: { side: "right", at: 0.25 },
    targetAnchor: { side: "left", at: 0.75 },
    labelPosition: { at: 0.3, offset: { x: 4, y: -10 } },
  })
  assert.deepEqual(reversed.sourceAnchor, { side: "left", at: 0.75 })
  assert.deepEqual(reversed.targetAnchor, { side: "right", at: 0.25 })
  assert.deepEqual(reversed.labelPosition, { at: 0.7, offset: { x: 4, y: -10 } })
})

check("spec 50 fonts: each element's family, the canvas style's otherwise, the default written on new elements", () => {
  assert.equal(resolvedFont(undefined, "sketch"), "hand")
  assert.equal(resolvedFont(undefined, "clean"), "normal")
  assert.equal(resolvedFont("code", "sketch"), "code")
  assert.match(fontClassOf("code", "clean"), /font-mono/)
  assert.match(fontClassOf(undefined, "sketch"), /font-sketch/)
  // "Follow style" writes nothing, so plain diagrams save as before.
  assert.equal(getCanvasPreferences().font, "auto")
  assert.equal("font" in createNoteNode({ x: 0, y: 0 }).data, false)
  assert.equal("font" in createCanvasEdge({ source: "a", target: "b", sourceHandle: null, targetHandle: null }).data!, false)
  setCanvasPreference("font", "code")
  try {
    assert.equal(createNoteNode({ x: 0, y: 0 }).data.font, "code")
    assert.equal(createTextNode({ x: 0, y: 0 }).data.font, "code")
    assert.equal(createCanvasEdge({ source: "a", target: "b", sourceHandle: null, targetHandle: null }).data!.font, "code")
  } finally {
    setCanvasPreference("font", "auto")
  }
})

check("spec 50 parsing: new fields round-trip, invalid ones are refused, plain diagrams save as before", () => {
  const nodes = [
    { id: "n1", type: CANVAS_NOTE_TYPE, position: { x: 0, y: 0 }, data: { text: "hi", tone: "info", font: "code" } },
    { id: "n2", type: CANVAS_NOTE_TYPE, position: { x: 0, y: 200 }, data: { text: "plain", tone: "info" } },
  ]
  const edge = {
    id: "e",
    type: CANVAS_EDGE_TYPE,
    source: "n1",
    target: "n2",
    data: {
      label: "GET /",
      sourceAnchor: { side: "bottom", at: 0.25 },
      targetAnchor: { side: "top", at: 0.5 },
      bend: { axis: "y", value: -12.5 },
      labelPosition: { at: 0.4, offset: { x: 10, y: -20 } },
      font: "hand",
    },
  }
  const loaded = parseCanvasSnapshot({ nodes, edges: [edge] })
  assert.ok(loaded)
  assert.deepEqual(loaded.edges[0].data, edge.data)
  assert.equal(loaded.nodes[0].data.font, "code")
  assert.equal("font" in loaded.nodes[1].data, false)
  assert.deepEqual(toCanvasSnapshot(loaded.nodes, loaded.edges), loaded)
  const invalid: Record<string, unknown>[] = [
    { sourceAnchor: { side: "middle", at: 0.5 } },
    { targetAnchor: { side: "top", at: 1.5 } },
    { bend: { axis: "z", value: 1 } },
    { bend: { axis: "x", value: Number.NaN } },
    { bend: { axis: "xy", x: 1 } },
    { labelPosition: { at: 0.5 } },
    { labelPosition: { at: -1, offset: { x: 0, y: 0 } } },
    { font: "comic" },
  ]
  for (const field of invalid) {
    assert.equal(parseCanvasSnapshot({ nodes, edges: [{ ...edge, data: { label: "", ...field } }] }), null, JSON.stringify(field))
  }
  assert.equal(parseCanvasSnapshot({ nodes: [{ ...nodes[0], data: { text: "x", tone: "info", font: 3 } }], edges: [] }), null)
  // A plain edge keeps exactly its old fields.
  const plain = { id: "p", type: CANVAS_EDGE_TYPE, source: "n1", target: "n2", sourceHandle: "right", targetHandle: "left", data: { label: "" } }
  assert.deepEqual(parseCanvasSnapshot({ nodes, edges: [plain] })!.edges[0], plain)
})

/** The canvas's own edge layout (spec 50) for a template's nodes and edges. */
function templateLayout(
  nodes: CanvasNode2[],
  edges: readonly CanvasEdge[],
  absolute: (node: CanvasNode2) => { x: number; y: number },
) {
  const lookup = new Map(
    nodes.map((node) => [
      node.id,
      {
        ...node,
        measured: { width: node.width, height: node.height },
        internals: { positionAbsolute: absolute(node) },
      },
    ]),
  )
  return layoutEdges(
    geometryNodesOf(lookup as unknown as Parameters<typeof geometryNodesOf>[0]),
    edges.map(geometryEdgeOf),
  )
}

check("every template: no two connections share a trunk at a component (spec 50)", () => {
  for (const template of CANVAS_TEMPLATES) {
    const diagram = localizeTemplate(template, templateText(LOCALES[0][1], template))
    const nodes = withLayoutSizes(diagram.nodes)
    const byId = new Map(nodes.map((node) => [node.id, node]))
    const absolute = (node: CanvasNode2): { x: number; y: number } => {
      const parent = node.parentId ? byId.get(node.parentId) : undefined
      const origin = parent ? absolute(parent) : { x: 0, y: 0 }
      return { x: origin.x + node.position.x, y: origin.y + node.position.y }
    }
    const layout = templateLayout(nodes, diagram.edges, absolute)
    const ends: { node: string; x: number; y: number; id: string }[] = []
    for (const edge of diagram.edges) {
      const geometry = layout.get(edge.id)!
      ends.push({ node: edge.source, x: geometry.source.x, y: geometry.source.y, id: edge.id })
      ends.push({ node: edge.target, x: geometry.target.x, y: geometry.target.y, id: edge.id })
    }
    for (let i = 0; i < ends.length; i += 1) {
      for (let j = i + 1; j < ends.length; j += 1) {
        const a = ends[i]
        const b = ends[j]
        if (a.node !== b.node || a.id === b.id) continue
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 8, `${template.id}: ${a.id} and ${b.id} share a point on ${a.node}`)
      }
    }
  }
})

function asNodeBox(box: LayoutBox) {
  return { position: { x: box.x, y: box.y }, width: box.width, height: box.height }
}

void (async () => {
  for (const [name, run] of asyncChecks) {
    await run()
    checks += 1
    console.log(`ok - ${name}`)
  }
  console.log(`
${checks} canvas snapshot checks passed.`)
})().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
