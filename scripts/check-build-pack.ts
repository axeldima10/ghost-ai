/**
 * Offline checks for spec 46 (build packs): `npm run pack:check`.
 *
 * - input limits: the questionnaire's answers (layout required, ≤ 1 000
 *   characters each, ≤ 6 000 as JSON), the request parser, the payload
 * - plan validation: 4–20 features numbered in order, dependencies earlier,
 *   slugs, components covered or listed as not covered
 * - layout file lists (split and single)
 * - zip round-trip and single-file reads
 * - "To define" lines, the progress tracker and the questionnaire prefill
 * - the whole generation core on a mock model, with the "URL shortener"
 *   starter template: split in English, single, and French; empty files
 *   retried once; an invalid plan retried once then refused
 * - low-level designs (spec 53): `lld` files in both layouts, contracts
 *   copied into the feature specs that build designed components, the
 *   components without a design in the tracker, AGENTS.md's `lld` rules,
 *   out-of-date designs in the overview, the designs and their rule in
 *   every file prompt
 *
 * Calls no provider and needs no environment variables.
 */
import { MockLanguageModelV4 } from "ai/test"

import {
  buildPackAnswersSchema,
  generateBuildPackPayloadSchema,
  MAX_BUILD_PACK_ANSWER_LENGTH,
  parseBuildPackRequestInput,
  type BuildPackAnswers,
  type BuildPackLayout,
} from "@/lib/build-pack-input"
import {
  AGENTS_FILE,
  buildPackFilePaths,
  buildProgressTracker,
  checkBuildPackPlan,
  collectToDefine,
  isToDefineText,
  toDefineItemOf,
  type BuildPackPlanDraft,
} from "@/lib/build-pack-plan"
import { canvasPrefill, prefillBuildPackAnswers } from "@/lib/build-pack-prefill"
import {
  isBuildPackPath,
  listBuildPackFiles,
  readBuildPackFile,
  unzipBuildPack,
  zipBuildPack,
} from "@/lib/build-pack-zip"
import { isComponentNode } from "@/lib/canvas-nodes"
import { designBasisHash, designBasisOf } from "@/lib/lld/basis"
import { describeDesignsForPack, lldDir, lldFilePaths, lldFlowsPath, packDesignsOf, undesignedComponentNames, type PackDesigns } from "@/lib/lld/pack"
import { LLD_DOCUMENT_VERSION, type ComponentDesignDoc } from "@/lib/lld/schema"
import { lldCanvasOf } from "@/lib/lld/canvas"
import type { Locale } from "@/lib/i18n/config"
import { localizeTemplate, templateOf } from "@/lib/starter-templates"
import enMessages from "@/messages/en.json"
import frMessages from "@/messages/fr.json"
import { describeComponentIds } from "@/trigger/build-pack/instructions"
import {
  BuildPackEmptyFileError,
  BuildPackPlanError,
  writeBuildPack,
} from "@/trigger/build-pack/write-pack"
import { describeCanvasForSpec, describeChatForSpec } from "@/trigger/spec/instructions"
import type { CanvasNode, CanvasSnapshot } from "@/types/canvas"

let failures = 0
let passes = 0

function check(name: string, condition: boolean): void {
  if (condition) {
    passes += 1
  } else {
    failures += 1
    console.error(`✗ ${name}`)
  }
}

async function rejects(promise: Promise<unknown>, type: new (...args: never[]) => Error): Promise<boolean> {
  try {
    await promise
    return false
  } catch (error) {
    return error instanceof type
  }
}

// ---------------------------------------------------------------------------
// Fixtures

type MessageTree = { [key: string]: string | MessageTree }

function urlShortener(locale: Locale): CanvasSnapshot {
  const template = templateOf("url-shortener")
  if (!template) throw new Error("The URL shortener template is missing")
  const messages = (locale === "fr" ? frMessages : enMessages) as unknown as MessageTree
  const items = ((messages.editor as MessageTree).templates as MessageTree).items as MessageTree
  const canvas = (items[template.messageKey] as MessageTree).canvas as MessageTree
  return localizeTemplate(template, (key, values) => {
    const text = canvas[key]
    if (typeof text !== "string") throw new Error(`Missing canvas message ${key}`)
    return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name])
  })
}

function draft(numbers: number[], extra: Partial<BuildPackPlanDraft["features"][number]>[] = []): BuildPackPlanDraft {
  return {
    features: numbers.map((number, index) => ({
      number,
      slug: `feature-${number}`,
      title: `Feature ${number}`,
      goal: `Delivers part ${number}.`,
      dependsOn: number > 1 ? [number - 1] : [],
      components: [],
      ...extra[index],
    })),
  }
}

// ---------------------------------------------------------------------------
// Mock model

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
}

interface MockScript {
  /** The plan answers, one per plan call (the last one repeats). */
  plans: string[]
  /** A file's content for a path; "" simulates an empty answer. */
  file: (path: string, attempt: number) => string
}

interface MockCalls {
  plan: number
  files: Map<string, number>
  prompts: string[]
}

function mockModel(script: MockScript): { model: MockLanguageModelV4; calls: MockCalls } {
  const calls: MockCalls = { plan: 0, files: new Map(), prompts: [] }
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      const prompt = JSON.stringify(options.prompt)
      calls.prompts.push(prompt)
      let text: string
      if (options.responseFormat?.type === "json") {
        text = script.plans[Math.min(calls.plan, script.plans.length - 1)] ?? "{}"
        calls.plan += 1
      } else {
        const path = /Now write `([^`]+)`/.exec(prompt)?.[1] ?? "unknown"
        const attempt = calls.files.get(path) ?? 0
        calls.files.set(path, attempt + 1)
        text = script.file(path, attempt)
      }
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: USAGE,
        warnings: [],
      }
    },
  })
  return { model, calls }
}

/** A plausible plan for the URL shortener: every component but the last. */
function shortenerPlan(nodes: readonly CanvasNode[]): string {
  const ids = nodes.filter(isComponentNode).map((node) => node.id)
  const covered = ids.slice(0, -1)
  const groups = [[], covered.slice(0, 3), covered.slice(3, 6), covered.slice(6)]
  return JSON.stringify({
    features: [
      { number: 1, slug: "Project Setup", title: "Project setup", goal: "Repository and tooling.", dependsOn: [], components: groups[0] },
      { number: 2, slug: "url-storage", title: "URL storage", goal: "Stores the links.", dependsOn: [1], components: groups[1] },
      { number: 3, slug: "redirects", title: "Redirects", goal: "Resolves codes.", dependsOn: [1, 2], components: [...groups[2], "not-on-canvas"] },
      { number: 4, slug: "analytics", title: "Click analytics", goal: "Counts clicks.", dependsOn: [3], components: groups[3] },
    ],
  })
}

function fileText(locale: Locale, path: string): string {
  const toDefine = locale === "fr" ? "À définir :" : "To define:"
  const assumed = locale === "fr" ? "Hypothèse :" : "Assumed:"
  if (path.includes("feature-specs/")) {
    return locale === "fr"
      ? `Lisez \`AGENTS.md\` avant de commencer.\n\nObjectif de cette unité.\n\n## Implémentation\n\n1. Créer le service.\n   - ${toDefine} le schéma de la table des liens\n\n## Limites du périmètre\n\n- Rien d'autre.\n\n## Vérifications finales\n\n- Les tests passent.\n`
      : `Read \`AGENTS.md\` before starting.\n\nGoal of this unit.\n\n## Implementation\n\n1. Build the service.\n   - ${toDefine} the links table's fields\n\n## Scope Limits\n\n- Nothing else.\n\n## Check When Done\n\n- Tests pass.\n`
  }
  // A fenced answer is unwrapped.
  return "```markdown\n# " + path + `\n\n${assumed} 100 reads per write.\n\n- **${toDefine}** the redirect endpoint's path\n\`\`\``
}

/** Two designs on the URL shortener: the URL store (up to date) and the shorten API (out of date). */
function shortenerDesigns(canvas: CanvasSnapshot): PackDesigns {
  const common = { version: LLD_DOCUMENT_VERSION as typeof LLD_DOCUMENT_VERSION, tech: "", assumptions: [], openQuestions: [], inconsistencies: [] }
  const store: ComponentDesignDoc = {
    ...common,
    nodeId: "urlStore",
    designType: "data",
    name: "URL store",
    kind: "nosql-database",
    summary: "Holds the links.",
    content: {
      entities: [
        {
          name: "links",
          fields: [
            { name: "code", type: "string", required: true, notes: "" },
            { name: "url", type: "text", required: true, notes: "" },
          ],
          primaryKey: ["code"],
          indexes: [],
          relations: [],
          notes: "",
        },
      ],
      accessPatterns: [],
      cacheKeys: [],
      storagePaths: [],
      retention: "",
    },
  }
  const api: ComponentDesignDoc = {
    ...common,
    nodeId: "shortenApi",
    designType: "service",
    name: "Shorten API",
    kind: "service",
    summary: "Creates short links.",
    content: {
      responsibilities: [],
      endpoints: [
        {
          method: "POST",
          path: "/links",
          summary: "Creates a link",
          auth: "public",
          request: [],
          response: [],
          statusCodes: [],
          errors: [],
          idempotency: "",
        },
      ],
      eventsConsumed: [],
      eventsPublished: [],
      calls: [],
      dataAccess: [],
      trigger: "",
      scaling: "",
      failure: "",
    },
  }
  const hashOf = (id: string) => {
    const basis = designBasisOf(canvas.nodes, canvas.edges, id)
    return basis ? designBasisHash(basis) : ""
  }
  const designs = packDesignsOf(
    canvas.nodes,
    canvas.edges,
    [
      { record: { basisHash: hashOf("urlStore") }, doc: store },
      { record: { basisHash: "stale" }, doc: api },
    ],
    { version: 1, flows: [{ key: "create", name: "Create a link", steps: [{ from: "shortenApi", to: "urlStore", message: "PutItem links", edgeId: null }] }] },
  )
  if (!designs) throw new Error("The design fixture matches no component")
  return designs
}

async function generate(locale: Locale, layout: BuildPackLayout, script?: Partial<MockScript>, withDesigns = false) {
  const canvas = urlShortener(locale)
  const designs = withDesigns ? shortenerDesigns(canvas) : null
  const { model, calls } = mockModel({
    plans: script?.plans ?? [shortenerPlan(canvas.nodes)],
    file: script?.file ?? ((path) => fileText(locale, path)),
  })
  const answers: BuildPackAnswers = { layout, purpose: "Short links." }
  const pack = await writeBuildPack({
    model,
    nodes: canvas.nodes,
    locale,
    designs,
    sources: {
      projectName: "Link shortener",
      answers,
      canvas: describeCanvasForSpec(canvas.nodes, canvas.edges),
      components: describeComponentIds(canvas.nodes),
      chat: describeChatForSpec([]),
      latestSpec: null,
      designs: designs
        ? describeDesignsForPack(designs, layout, undesignedComponentNames(lldCanvasOf(canvas.nodes, canvas.edges), designs))
        : null,
    },
  })
  return { pack, calls, canvas, designs }
}

async function main() {
  // --- Input limits -----------------------------------------------------------
  const long = "a".repeat(MAX_BUILD_PACK_ANSWER_LENGTH)
  check("layout alone is valid", buildPackAnswersSchema.safeParse({ layout: "split" }).success)
  check("layout is required", !buildPackAnswersSchema.safeParse({ purpose: "x" }).success)
  check("unknown layout refused", !buildPackAnswersSchema.safeParse({ layout: "zip" }).success)
  check("1 000 characters accepted", buildPackAnswersSchema.safeParse({ layout: "single", purpose: long }).success)
  check(
    "1 001 characters refused",
    !buildPackAnswersSchema.safeParse({ layout: "single", purpose: `${long}a` }).success,
  )
  const blank = buildPackAnswersSchema.safeParse({ layout: "split", purpose: "  ", stack: " Go " })
  check(
    "blank answers dropped, others trimmed",
    blank.success && !("purpose" in blank.data) && blank.data.stack === "Go",
  )
  const quoted = '"'.repeat(MAX_BUILD_PACK_ANSWER_LENGTH)
  check(
    "answers over 6 000 characters as JSON refused",
    !buildPackAnswersSchema.safeParse({
      layout: "split",
      purpose: quoted,
      users: quoted,
      stack: quoted,
      scope: quoted,
      constraints: quoted,
    }).success,
  )
  check(
    "unknown answer fields dropped",
    JSON.stringify(buildPackAnswersSchema.parse({ layout: "split", extra: "x" })) === '{"layout":"split"}',
  )
  const request = (body: unknown) =>
    parseBuildPackRequestInput(new Request("http://x", { method: "POST", body: JSON.stringify(body) }))
  const okRequest = await request({ roomId: "room-1", answers: { layout: "split" } })
  check("request: roomId + answers", okRequest.ok && okRequest.value.locale === "en")
  const badModel = await request({ roomId: "room-1", answers: { layout: "split" }, modelId: "" })
  check("request: malformed model is invalid_model", !badModel.ok && badModel.error === "invalid_model")
  const noLayout = await request({ roomId: "room-1", answers: {} })
  check("request: missing layout refused", !noLayout.ok)
  const payload = generateBuildPackPayloadSchema.parse({
    projectId: "p",
    roomId: "p",
    answers: { layout: "split" },
    connectionId: "c",
    userId: "u",
    apiKey: "sk-secret",
  })
  check("payload drops a key sent by mistake", !JSON.stringify(payload).includes("sk-secret"))

  // --- Plan validation --------------------------------------------------------
  const valid = checkBuildPackPlan(draft([1, 2, 3, 4], [{ components: ["a"] }, { components: ["b", "zzz"] }]), ["a", "b", "c"])
  check("valid plan accepted", valid.ok)
  check("unknown component IDs dropped", valid.ok && !valid.plan.features[1].components.includes("zzz"))
  check("uncovered components listed", valid.ok && valid.uncovered.join() === "c")
  check("3 features refused", !checkBuildPackPlan(draft([1, 2, 3]), []).ok)
  check("21 features refused", !checkBuildPackPlan(draft(Array.from({ length: 21 }, (_, i) => i + 1)), []).ok)
  check("20 features accepted", checkBuildPackPlan(draft(Array.from({ length: 20 }, (_, i) => i + 1)), []).ok)
  check("gap in numbers refused", !checkBuildPackPlan(draft([1, 2, 4, 5]), []).ok)
  check("repeated number refused", !checkBuildPackPlan(draft([1, 2, 2, 3]), []).ok)
  const shuffled = checkBuildPackPlan(draft([3, 1, 4, 2]), [])
  check("out-of-order list sorted", shuffled.ok && shuffled.plan.features.map((f) => f.number).join() === "1,2,3,4")
  check(
    "dependency on a later feature refused",
    !checkBuildPackPlan(draft([1, 2, 3, 4], [{}, { dependsOn: [3] }]), []).ok,
  )
  check("self dependency refused", !checkBuildPackPlan(draft([1, 2, 3, 4], [{}, { dependsOn: [2] }]), []).ok)
  check("dependency 0 refused", !checkBuildPackPlan(draft([1, 2, 3, 4], [{ dependsOn: [0] }]), []).ok)
  const slugged = checkBuildPackPlan(draft([1, 2, 3, 4], [{ slug: "Mise en Œuvre du Projet!" }]), [])
  check("slug normalized to ASCII kebab-case", slugged.ok && slugged.plan.features[0].slug === "mise-en-uvre-du-projet")
  check("duplicate slug refused", !checkBuildPackPlan(draft([1, 2, 3, 4], [{ slug: "x" }, { slug: "x" }]), []).ok)
  check("missing title refused", !checkBuildPackPlan(draft([1, 2, 3, 4], [{ title: " " }]), []).ok)

  // --- Layout file lists ------------------------------------------------------
  if (valid.ok) {
    const split = buildPackFilePaths("split", valid.plan)
    check(
      "split layout files",
      split.join() ===
        [
          "AGENTS.md",
          "context/project-overview.md",
          "context/architecture-context.md",
          "context/code-standards.md",
          "context/ai-workflow-rules.md",
          "context/progress-tracker.md",
          "context/feature-specs/01-feature-1.md",
          "context/feature-specs/02-feature-2.md",
          "context/feature-specs/03-feature-3.md",
          "context/feature-specs/04-feature-4.md",
        ].join(),
    )
    const single = buildPackFilePaths("single", valid.plan)
    check(
      "single layout files",
      single.join() ===
        [
          "AGENTS.md",
          "feature-specs/01-feature-1.md",
          "feature-specs/02-feature-2.md",
          "feature-specs/03-feature-3.md",
          "feature-specs/04-feature-4.md",
        ].join(),
    )
    check("every layout path is a valid pack path", [...split, ...single].every(isBuildPackPath))
  }

  // --- Zip round-trip ---------------------------------------------------------
  const files = [
    { path: "AGENTS.md", content: "# Agents\n\nÀ définir : tout — 🚀\n" },
    { path: "context/feature-specs/01-setup.md", content: "Read first.\n" },
    { path: "context/project-overview.md", content: "" },
  ]
  const zip = zipBuildPack(files)
  check("zip starts with the PK signature", zip[0] === 0x50 && zip[1] === 0x4b)
  const unzipped = unzipBuildPack(zip)
  check(
    "zip round-trip keeps every file and byte",
    unzipped.length === files.length &&
      files.every((file) => unzipped.find((entry) => entry.path === file.path)?.content === file.content),
  )
  check("zip lists files in order", listBuildPackFiles(zip).join() === files.map((file) => file.path).join())
  check("zip reads one file", readBuildPackFile(zip, "AGENTS.md") === files[0].content)
  check("zip: a missing file is null", readBuildPackFile(zip, "nope.md") === null)
  check("zip: traversal path is null", readBuildPackFile(zip, "../AGENTS.md") === null)
  check("path rules", !isBuildPackPath("/AGENTS.md") && !isBuildPackPath("a/../b.md") && !isBuildPackPath("a.txt") && !isBuildPackPath(".env.md"))
  let duplicateRefused = false
  try {
    zipBuildPack([files[0], files[0]])
  } catch {
    duplicateRefused = true
  }
  check("zip refuses a duplicate path", duplicateRefused)

  // --- To define, progress tracker --------------------------------------------
  check("To define line", toDefineItemOf("To define: the schema") === "the schema")
  check("To define in a bold list item", toDefineItemOf("- **To define:** the API") === "the API")
  check("À définir line", toDefineItemOf("1. À définir : le format") === "le format")
  check("plain line is not To define", toDefineItemOf("We define the schema later") === null)
  check("highlight check", isToDefineText("To define: x") && !isToDefineText("Assumed: 10 rps"))
  const items = collectToDefine([
    { path: "a.md", content: "To define: X\nTo define: x\n- To define: Y" },
    { path: "b.md", content: "À définir : Z" },
  ])
  check("To define items gathered once each", items.map((item) => item.text).join() === "X,Y,Z")
  if (valid.ok) {
    const tracker = buildProgressTracker("en", "split", valid.plan, items)
    check(
      "tracker lists every feature not started",
      valid.plan.features.every((feature) => tracker.includes(`context/feature-specs/${String(feature.number).padStart(2, "0")}-`)) &&
        (tracker.match(/not started/g) ?? []).length === valid.plan.features.length,
    )
    check("tracker lists every To define item", items.every((item) => tracker.includes(item.text)))
    check("tracker in French", buildProgressTracker("fr", "split", valid.plan, []).includes("pas commencée"))
  }

  // --- Prefill ----------------------------------------------------------------
  const shortener = urlShortener("en")
  const assumedNote: CanvasNode = {
    id: "assumed",
    type: "canvasNote",
    position: { x: 0, y: 0 },
    data: { text: "Assumed: 10 M links, 1 000 redirects/s", tone: "info" },
  } as CanvasNode
  const fromCanvas = canvasPrefill({
    projectName: "Link shortener",
    firstPrompt: "Design a URL shortener",
    nodes: [...shortener.nodes, assumedNote],
  })
  check("prefill purpose: name and first prompt", fromCanvas.purpose === "Link shortener: Design a URL shortener")
  check("prefill users: Assumed notes", fromCanvas.users === "Assumed: 10 M links, 1 000 redirects/s")
  check("prefill stack: canvas technologies", (fromCanvas.stack ?? "").includes("DynamoDB"))
  check("prefill: no Assumed note, no users", canvasPrefill({ projectName: "x", firstPrompt: null, nodes: shortener.nodes }).users === undefined)
  const first = prefillBuildPackAnswers({ projectName: "Link shortener", firstPrompt: null, nodes: shortener.nodes }, null)
  check("prefill from the canvas first, split by default", first.layout === "split" && first.purpose === "Link shortener")
  const again = prefillBuildPackAnswers(
    { projectName: "Link shortener", firstPrompt: null, nodes: shortener.nodes },
    { layout: "single", purpose: "Edited purpose", scope: "Only redirects" },
  )
  check(
    "prefill then from the last pack",
    again.layout === "single" && again.purpose === "Edited purpose" && again.scope === "Only redirects" && again.stack === first.stack,
  )

  // --- Generation core on a mock model ----------------------------------------
  for (const [locale, layout] of [
    ["en", "split"],
    ["en", "single"],
    ["fr", "split"],
    ["fr", "single"],
  ] as const) {
    const label = `${locale} ${layout}`
    const { pack, calls, canvas } = await generate(locale, layout)
    const paths = pack.files.map((file) => file.path)
    const features = paths.filter((path) => path.includes("feature-specs/"))
    check(`${label}: file list matches the layout`, paths.join() === buildPackFilePaths(layout, pack.plan).join())
    check(`${label}: 4–20 numbered features`, features.length >= 4 && features.length <= 20)
    check(
      `${label}: every dependency points earlier`,
      pack.plan.features.every((feature) => feature.dependsOn.every((dep) => dep < feature.number)),
    )
    const componentIds = canvas.nodes.filter(isComponentNode).map((node) => node.id)
    const covered = new Set(pack.plan.features.flatMap((feature) => feature.components))
    check(
      `${label}: every component covered or listed as not covered`,
      componentIds.every((id) => covered.has(id) || pack.uncovered.includes(id)) && pack.uncovered.length === 1,
    )
    const overviewPath = layout === "split" ? "context/project-overview.md" : AGENTS_FILE
    const overview = pack.files.find((file) => file.path === overviewPath)?.content ?? ""
    const notCoveredHeading = locale === "fr" ? "## Pas encore couvert" : "## Not covered yet"
    check(`${label}: overview lists what is not covered`, overview.includes(notCoveredHeading))
    const tracker =
      layout === "split"
        ? (pack.files.find((file) => file.path === "context/progress-tracker.md")?.content ?? "")
        : overview
    check(`${label}: progress tracker lists every feature`, pack.plan.features.every((feature) => tracker.includes(feature.title)))
    check(`${label}: progress tracker gathers To define items`, pack.toDefineCount >= 2 && tracker.includes(locale === "fr" ? "À définir :" : "To define:"))
    check(`${label}: fenced answers unwrapped`, pack.files.every((file) => !file.content.startsWith("```")))
    check(`${label}: file names in English kebab-case`, features.every((path) => /\/\d{2}-[a-z0-9-]+\.md$/.test(path)))
    check(
      `${label}: one plan call, one call per model-written file`,
      calls.plan === 1 && calls.prompts.length === 1 + [...calls.files.values()].reduce((sum, count) => sum + count, 0),
    )
    check(
      `${label}: the prompt asks for the language`,
      calls.prompts.some((prompt) => prompt.includes(locale === "fr" ? "French (fran" : "Write the prose, titles and headings in English")),
    )
    check(
      `${label}: implementation parameters are never assumed`,
      calls.prompts
        .filter((prompt) => prompt.includes("Now write"))
        .every((prompt) => prompt.includes("Never use") && prompt.includes("timeouts, retries, buffer")),
    )
    const featureSpec = pack.files.find((file) => file.path.includes("feature-specs/"))?.content ?? ""
    const headings = locale === "fr" ? ["## Implémentation", "## Limites du périmètre", "## Vérifications finales"] : ["## Implementation", "## Scope Limits", "## Check When Done"]
    check(`${label}: feature spec structure`, headings.every((heading) => featureSpec.includes(heading)))
    const zipped = zipBuildPack(pack.files)
    check(`${label}: zip holds the same files`, listBuildPackFiles(zipped).join() === paths.join())
  }

  // --- Low-level designs (spec 53) ----------------------------------------------
  for (const [locale, layout] of [
    ["en", "split"],
    ["fr", "single"],
  ] as const) {
    const label = `${locale} ${layout} with designs`
    const { pack, calls, designs } = await generate(locale, layout, undefined, true)
    if (!designs) throw new Error("no designs")
    const paths = pack.files.map((file) => file.path)
    const dir = lldDir(layout)
    const lldFiles = paths.filter((path) => path.startsWith(`${dir}/`))
    check(`${label}: one lld file per designed component plus flows.md`, lldFiles.length === 3 && paths.includes(lldFlowsPath(layout)))
    const filePaths = lldFilePaths(layout, designs)
    check(`${label}: lld file names in English-safe kebab-case`, [...filePaths.values()].every((path) => /^[a-z/]+\/[a-z0-9-]+\.md$/.test(path)))
    check(`${label}: the model files come first, as before`, paths.slice(0, buildPackFilePaths(layout, pack.plan).length).join() === buildPackFilePaths(layout, pack.plan).join())
    const storeFile = pack.files.find((file) => file.path === filePaths.get("urlStore"))
    check(`${label}: the store's file holds its entity`, storeFile !== undefined && storeFile.content.includes("`code`"))
    const apiFile = pack.files.find((file) => file.path === filePaths.get("shortenApi"))
    check(`${label}: an out-of-date design says so in its file`, apiFile !== undefined && apiFile.content.includes("> "))
    for (const feature of pack.plan.features) {
      const file = pack.files.find((item) => item.path.endsWith(`${String(feature.number).padStart(2, "0")}-${feature.slug}.md`))?.content ?? ""
      const builds = feature.components.filter((id) => designs.items.some((item) => item.doc.nodeId === id))
      const heading = locale === "fr" ? "## Contrats" : "## Contracts"
      check(
        `${label}: feature ${feature.number} has contracts only for designed components`,
        builds.length > 0 ? file.includes(heading) && file.includes(`${dir}/`) : !file.includes(heading),
      )
      if (builds.includes("urlStore")) check(`${label}: the store's entity is copied`, file.includes("`links`"))
      if (builds.includes("shortenApi")) check(`${label}: the API's endpoint is copied`, file.includes("`POST /links`"))
    }
    const agents = pack.files.find((file) => file.path === AGENTS_FILE)?.content ?? ""
    check(`${label}: AGENTS.md says when to read the lld files`, agents.includes(`\`${dir}/\``) && agents.includes(lldFlowsPath(layout)))
    const overview = pack.files.find((file) => file.path === (layout === "split" ? "context/project-overview.md" : AGENTS_FILE))?.content ?? ""
    check(`${label}: the overview names the out-of-date design`, overview.includes(locale === "fr" ? "## Conceptions périmées" : "## Out-of-date designs"))
    const tracker = layout === "split" ? (pack.files.find((file) => file.path === "context/progress-tracker.md")?.content ?? "") : agents
    const undesigned = undesignedComponentNames(designs.canvas, designs)
    check(
      `${label}: the tracker lists the components without a design`,
      undesigned.length > 0 && undesigned.every((name) => tracker.includes(`- ${name}`)) && !tracker.includes(`- ${designs.canvas.components.get("urlStore")?.name}\n`),
    )
    const filePrompts = calls.prompts.filter((prompt) => prompt.includes("Now write"))
    check(`${label}: every file prompt carries the designs`, filePrompts.every((prompt) => prompt.includes("Low-level designs (one file per component") && prompt.includes("POST /links")))
    check(`${label}: To define is ruled out for designed components`, filePrompts.every((prompt) => prompt.includes("never write") && prompt.includes("for what its design gives")))
    check(`${label}: the zip holds the lld files`, listBuildPackFiles(zipBuildPack(pack.files)).join() === paths.join())
  }
  // Without designs, nothing changes.
  const plain = await generate("en", "split")
  check("without designs: no lld file, no contracts", plain.pack.files.every((file) => !file.path.includes("lld/") && !file.content.includes("## Contracts")))
  check("without designs: no designs block in the prompts", plain.calls.prompts.every((prompt) => !prompt.includes("Low-level designs (one file")))

  // Empty file retried once, then the run fails.
  const once = await generate("en", "split", {
    file: (path, attempt) => (path === "AGENTS.md" && attempt === 0 ? "   " : fileText("en", path)),
  })
  check("empty file retried once", once.calls.files.get("AGENTS.md") === 2 && once.pack.files.length > 0)
  check(
    "empty file twice fails the run",
    await rejects(
      generate("en", "split", { file: (path) => (path === "context/code-standards.md" ? "" : fileText("en", path)) }),
      BuildPackEmptyFileError,
    ),
  )
  // Invalid plan: a second attempt with the problems, then refused.
  const shortenerNodes = urlShortener("en").nodes
  // No features at all: refused by the count rule.
  const badPlan = JSON.stringify({ features: [] })
  const retried = await generate("en", "single", { plans: [badPlan, shortenerPlan(shortenerNodes)] })
  check(
    "invalid plan retried with its problems",
    retried.calls.plan === 2 && retried.calls.prompts.some((prompt) => prompt.includes("previous plan was refused")),
  )
  check("invalid plan twice refused", await rejects(generate("en", "split", { plans: [badPlan] }), BuildPackPlanError))
  check("plan not matching the schema refused", await rejects(generate("en", "split", { plans: ["not json"] }), BuildPackPlanError))

  console.log(`${passes} checks passed${failures ? `, ${failures} failed` : ""}.`)
  if (failures) process.exit(1)
}

if (process.argv.includes("--print")) void printSample()
else void main()

/** `--print`: shows one generated pack (French, single layout) for a manual look. */
async function printSample() {
  const { pack } = await generate("fr", "single")
  for (const file of pack.files) console.log(`===== ${file.path}\n${file.content}`)
}
