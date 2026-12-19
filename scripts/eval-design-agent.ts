/**
 * Design agent evaluation (spec 41): `npm run eval:design`.
 *
 * Runs the design agent (the same `runDesign` the Trigger.dev task uses:
 * model, tools and final review) on 5 reference prompts, each in a throwaway
 * Liveblocks room that is deleted afterwards, then prints a scorecard:
 * % of components with a kind, % with a technology, % of edges with an action
 * and a protocol, zones and notes used, overlaps left, model steps used.
 * Then it extends the first design with a follow-up request and counts the
 * existing nodes that moved (it should be none).
 *
 * Needs LIVEBLOCKS_SECRET_KEY and the chosen provider's key in the
 * environment (read from `.env.local` by the npm script): unlike the app's
 * runs (spec 45: each user's own connection), the eval uses environment
 * keys. `--provider=anthropic|openai|google|openai-compatible` (default
 * google) reads ANTHROPIC_API_KEY, OPENAI_API_KEY,
 * GOOGLE_GENERATIVE_AI_API_KEY, or OPENAI_COMPATIBLE_API_KEY with
 * OPENAI_COMPATIBLE_BASE_URL; `--model=<id>` picks the model (default: the
 * provider's first curated model in `lib/ai-providers.ts`; required for
 * openai-compatible). It calls the real model: each prompt costs a few
 * requests, so runs are spaced out.
 *
 * Options: `--prompts=1,3` runs only those prompts; `--verbose` prints
 * every tool call; `--no-extend` skips the
 * follow-up; `--keep` keeps the rooms (their IDs are printed).
 */
import { mutateFlow } from "@liveblocks/react-flow/node"
import { APICallError, RetryError, type LanguageModel } from "ai"

import { createLanguageModel } from "@/lib/ai-model"
import { AI_PROVIDER_INFO, isAiProvider, normalizeBaseUrl, type AiProvider } from "@/lib/ai-providers"
import { isComponentNode, isNoteNode, isZoneNode } from "@/lib/canvas-nodes"
import { readHierarchy } from "@/lib/canvas-zones"
import { boxesOverlap, withLayoutSizes } from "@/lib/design-review"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"
import { readCanvas } from "@/trigger/design/canvas-tools"
import { getTaskLiveblocks } from "@/trigger/design/liveblocks-client"
import { MAX_DESIGN_STEPS, runDesign, type DesignRunResult } from "@/trigger/design/run-design"

const REFERENCE_PROMPTS = [
  ["URL shortener", "Design a URL shortener"],
  ["Chat app", "Design a chat app with one-to-one and group conversations, online presence and push notifications"],
  ["E-commerce checkout", "Design the checkout of an e-commerce site: cart, payment with a payment provider, order confirmation email and inventory updates"],
  ["News feed", "Design a social news feed: users post updates and see a ranked feed of the people they follow"],
  ["Video upload pipeline", "Design a video upload pipeline: users upload videos that are transcoded into several resolutions and streamed through a CDN"],
] as const

const FOLLOW_UP =
  "Add click analytics: record every redirect asynchronously and show daily click counts per link."

/** Pause between model-heavy runs, for the free tier's requests per minute. */
const PAUSE_MS = 20_000

interface Scorecard {
  name: string
  components: number
  withKind: number
  withTech: number
  edges: number
  withActionAndProtocol: number
  zones: number
  notes: number
  overlaps: number
  steps: number
  seconds: number
  unfixed: string
}

function percent(part: number, whole: number): string {
  return whole === 0 ? "–" : `${Math.round((part / whole) * 100)}%`
}

/** `--verbose` prints every tool call and its answer. */
const verbose = process.argv.includes("--verbose")

/** Environment variable holding each provider's key for the eval. */
const KEY_VARIABLES: Record<AiProvider, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  "openai-compatible": "OPENAI_COMPATIBLE_API_KEY",
}

/** The model from `--provider` / `--model` and the environment's key. */
function evalModel(args: readonly string[]): { model: LanguageModel; label: string } {
  const option = (name: string) =>
    args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
  const provider = option("provider") ?? "google"
  if (!isAiProvider(provider)) {
    throw new Error(`--provider must be one of: ${Object.keys(AI_PROVIDER_INFO).join(", ")}`)
  }
  const modelId = option("model") ?? AI_PROVIDER_INFO[provider].models[0]?.id
  if (!modelId) throw new Error(`--model is required for ${provider}`)
  const apiKey = process.env[KEY_VARIABLES[provider]]
  if (!apiKey) throw new Error(`Set ${KEY_VARIABLES[provider]} to run the eval with ${provider}`)
  const rawBaseUrl = process.env.OPENAI_COMPATIBLE_BASE_URL
  if (provider === "openai-compatible" && !rawBaseUrl) {
    throw new Error("Set OPENAI_COMPATIBLE_BASE_URL to run the eval with openai-compatible")
  }
  const baseUrl = provider === "openai-compatible" && rawBaseUrl ? normalizeBaseUrl(rawBaseUrl) : null
  return {
    model: createLanguageModel({ provider, modelId, baseUrl, apiKey }),
    label: `${provider} / ${modelId}`,
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Overlapping pairs among items that are not zones. */
function countOverlaps(nodes: readonly CanvasNode[]): number {
  const sized = withLayoutSizes(nodes).filter((node) => !isZoneNode(node))
  const absolute = readHierarchy(withLayoutSizes(nodes)).absolute
  const boxes = sized.map((node) => ({
    position: absolute.get(node.id) ?? node.position,
    width: node.width,
    height: node.height,
  }))
  let overlaps = 0
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxesOverlap(boxes[i], boxes[j])) overlaps += 1
    }
  }
  return overlaps
}

function score(
  name: string,
  canvas: { nodes: CanvasNode[]; edges: CanvasEdge[] },
  result: DesignRunResult,
  seconds: number,
): Scorecard {
  const components = canvas.nodes.filter(isComponentNode)
  const { issues } = result.review
  return {
    name,
    components: components.length,
    withKind: components.filter((node) => node.data.kind).length,
    withTech: components.filter((node) => node.data.tech).length,
    edges: canvas.edges.length,
    withActionAndProtocol: canvas.edges.filter(
      (edge) => edge.data?.label.trim() && edge.data.protocol,
    ).length,
    zones: canvas.nodes.filter(isZoneNode).length,
    notes: canvas.nodes.filter(isNoteNode).length,
    overlaps: countOverlaps(canvas.nodes),
    steps: result.steps,
    seconds,
    unfixed:
      [
        issues.unlabeledEdges && `${issues.unlabeledEdges} unlabeled`,
        issues.vagueLabels && `${issues.vagueLabels} vague labels`,
        issues.overlaps && `${issues.overlaps} overlaps`,
        issues.zoneConflicts && `${issues.zoneConflicts} zone conflicts`,
        issues.overlappingLines && `${issues.overlappingLines} overlapping lines`,
      ]
        .filter(Boolean)
        .join(", ") || "none",
  }
}

/** Most attempts per run when the model is rate limited or overloaded. */
const MAX_ATTEMPTS = 3

/**
 * Runs the agent, waiting and retrying when the model answers 429 (rate
 * limit) or 503 (overloaded). Each retry starts from the canvas the first
 * attempt saw (empty for a new design, the design itself for a follow-up),
 * undoing whatever the failed attempt wrote.
 */
async function designOnce(prompt: string, roomId: string, model: LanguageModel): Promise<{ result: DesignRunResult; seconds: number }> {
  const baseline = await readCanvas(roomId)
  for (let attempt = 1; ; attempt++) {
    const started = Date.now()
    let steps = 0
    try {
      const canvas = await readCanvas(roomId)
      const result = await runDesign({
        prompt,
        roomId,
        locale: "en",
        canvas,
        presence: { moveTo: async () => {} },
        model,
        onStepEnd: (tally, calls) => {
          steps += 1
          console.log(`  step ${steps} (${Math.round((Date.now() - started) / 1000)} s): ${JSON.stringify(tally)}`)
          if (verbose) {
            for (const call of calls) {
              console.log(`    ${call.tool} ${JSON.stringify(call.input)} → ${JSON.stringify(call.output)}`)
            }
          }
        },
      })
      return { result, seconds: Math.round((Date.now() - started) / 1000) }
    } catch (error) {
      const cause = RetryError.isInstance(error) ? error.lastError : error
      const busy =
        APICallError.isInstance(cause) && (cause.statusCode === 429 || cause.statusCode === 503)
      if (!busy || attempt >= MAX_ATTEMPTS) throw error
      console.log(`  model busy (${APICallError.isInstance(cause) ? cause.statusCode : "?"}); restoring the room, waiting 60 s and retrying`)
      await restoreRoom(roomId, baseline)
      await sleep(60_000)
    }
  }
}

/** Puts the room's canvas back to `baseline`, dropping everything else. */
async function restoreRoom(
  roomId: string,
  baseline: { nodes: CanvasNode[]; edges: CanvasEdge[] },
): Promise<void> {
  await mutateFlow<CanvasNode, CanvasEdge>({ client: getTaskLiveblocks(), roomId }, (flow) => {
    flow.removeEdges(flow.edges.map((edge) => edge.id))
    flow.removeNodes(flow.nodes.map((node) => node.id))
    flow.addNodes(baseline.nodes)
    flow.addEdges(baseline.edges)
  })
}

function printScorecards(cards: readonly Scorecard[]): void {
  console.log("\n| Prompt | Components | With kind | With tech | Edges | Action + protocol | Zones | Notes | Overlaps | Steps | Time | Left by the review |")
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const card of cards) {
    console.log(
      `| ${card.name} | ${card.components} | ${percent(card.withKind, card.components)} | ${percent(card.withTech, card.components)} | ${card.edges} | ${percent(card.withActionAndProtocol, card.edges)} | ${card.zones} | ${card.notes} | ${card.overlaps} | ${card.steps}/${MAX_DESIGN_STEPS} | ${card.seconds} s | ${card.unfixed} |`,
    )
  }
  const total = (pick: (card: Scorecard) => number) => cards.reduce((sum, card) => sum + pick(card), 0)
  console.log(
    `| **All** | ${total((c) => c.components)} | ${percent(total((c) => c.withKind), total((c) => c.components))} | ${percent(total((c) => c.withTech), total((c) => c.components))} | ${total((c) => c.edges)} | ${percent(total((c) => c.withActionAndProtocol), total((c) => c.edges))} | ${cards.filter((c) => c.zones > 0).length}/${cards.length} used | ${cards.filter((c) => c.notes > 0).length}/${cards.length} used | ${total((c) => c.overlaps)} | max ${Math.max(...cards.map((c) => c.steps))} | max ${Math.max(...cards.map((c) => c.seconds))} s | |`,
  )
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const keep = args.includes("--keep")
  const extend = !args.includes("--no-extend")
  const only = args.find((arg) => arg.startsWith("--prompts="))
  const chosen = only
    ? only.slice("--prompts=".length).split(",").map((n) => Number(n) - 1)
    : REFERENCE_PROMPTS.map((_, index) => index)

  const { model, label } = evalModel(args)
  console.log(`Model: ${label}`)
  const liveblocks = getTaskLiveblocks()
  const stamp = Date.now()
  const cards: Scorecard[] = []
  const rooms: string[] = []

  try {
    for (const [position, index] of chosen.entries()) {
      const [name, prompt] = REFERENCE_PROMPTS[index]
      const roomId = `eval-design-${stamp}-${index + 1}`
      rooms.push(roomId)
      await liveblocks.createRoom(roomId, { defaultAccesses: [] })
      if (position > 0) await sleep(PAUSE_MS)
      console.log(`${name}: "${prompt}" (room ${roomId})`)
      const { result, seconds } = await designOnce(prompt, roomId, model)
      const canvas = await readCanvas(roomId)
      const card = score(name, canvas, result, seconds)
      cards.push(card)
      console.log(`  ${card.components} components, ${card.edges} edges, ${card.zones} zones, ${card.notes} notes in ${card.steps} steps (${seconds} s)`)
      if (result.review.details.length > 0) console.log(`  left by the review: ${result.review.details.join("; ")}`)
      console.log(`  summary: ${result.summary}`)
    }
    printScorecards(cards)

    if (extend && rooms.length > 0) {
      const roomId = rooms[0]
      await sleep(PAUSE_MS)
      const before = await readCanvas(roomId)
      const positions = readHierarchy(before.nodes).absolute
      console.log(`\nExtending ${REFERENCE_PROMPTS[chosen[0]][0]}: "${FOLLOW_UP}"`)
      const { result } = await designOnce(FOLLOW_UP, roomId, model)
      const after = await readCanvas(roomId)
      const now = readHierarchy(after.nodes).absolute
      const moved = before.nodes.filter((node) => {
        const was = positions.get(node.id)
        const is = now.get(node.id)
        return !isZoneNode(node) && was && is && (was.x !== is.x || was.y !== is.y)
      })
      const removed = before.nodes.filter((node) => !after.nodes.some((other) => other.id === node.id))
      console.log(
        `  ${after.nodes.length - before.nodes.length} nodes added, ${after.edges.length - before.edges.length} edges added; existing nodes moved: ${moved.length}${moved.length > 0 ? ` (${moved.map((node) => node.id).join(", ")})` : ""}; removed: ${removed.length}`,
      )
      console.log(`  summary: ${result.summary}`)
    }
  } finally {
    if (keep) {
      console.log(`\nRooms kept: ${rooms.join(", ")}`)
    } else {
      for (const roomId of rooms) await liveblocks.deleteRoom(roomId).catch(() => {})
    }
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
