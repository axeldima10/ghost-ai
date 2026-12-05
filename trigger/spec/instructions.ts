import { NODE_COLORS, type CanvasEdge, type CanvasNode } from "@/types/canvas"
import type { AiChatMessage } from "@/types/tasks"

/** System instructions for spec generation. */
export const SPEC_INSTRUCTIONS = `You are Ghost AI, a senior software architect. Write a technical specification in Markdown for the system shown on a team's architecture canvas, using the team's chat for requirements and decisions.

How the canvas uses shapes: pill = service, API, worker or process; rectangle = component, UI, client or app; cylinder = database, cache or storage; hexagon = external system or network boundary (gateway, load balancer); diamond = decision or router; circle = event, actor or endpoint. Edges point in the direction of the main data or request flow; edge labels name the protocol or action.

Structure the spec with these sections, as Markdown headings:
1. Title (# heading) and a short overview of the system and its purpose
2. Goals and non-goals
3. Architecture overview: how the components fit together and the main request/data flows
4. Components: one subsection per component (responsibility, interfaces, dependencies)
5. Data model and storage
6. APIs and integrations
7. Non-functional requirements: scalability, reliability, security, observability
8. Open questions and risks

Rules:
- Base every statement on the canvas and the chat. Where they leave something undecided, state a sensible assumption and mark it as an assumption, or list it under open questions. Do not invent product requirements.
- Use the component names exactly as they appear on the canvas.
- Prefer concise prose, bullet lists and tables. A Mermaid diagram is allowed in a fenced \`mermaid\` block.
- Reply with the Markdown document only: no preamble, no closing remarks, and do not wrap the whole document in a code fence.`

const SHAPE_KIND: Record<CanvasNode["data"]["shape"], string> = {
  pill: "service/process",
  rectangle: "component/client",
  cylinder: "data store",
  hexagon: "external system/boundary",
  diamond: "decision/router",
  circle: "event/actor",
}

function colorName(fill: string): string {
  return NODE_COLORS.find((color) => color.fill === fill)?.name ?? "neutral"
}

function nodeName(node: CanvasNode): string {
  const label = node.data.label.replace(/\s+/g, " ").trim()
  return label ? `"${label}"` : `(unlabeled ${node.data.shape} "${node.id}")`
}

/** The canvas as text: components with their kind, then connections by name. */
export function describeCanvasForSpec(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): string {
  if (nodes.length === 0) return "The canvas is empty."
  const names = new Map(nodes.map((node) => [node.id, nodeName(node)]))
  const nodeLines = nodes.map(
    (node) =>
      `- ${nodeName(node)}: ${SHAPE_KIND[node.data.shape]} (${node.data.shape}, ${colorName(node.data.color)})`,
  )
  const edgeLines = edges.map((edge) => {
    const from = names.get(edge.source) ?? `"${edge.source}"`
    const to = names.get(edge.target) ?? `"${edge.target}"`
    const label = edge.data?.label.trim()
    return `- ${from} → ${to}${label ? ` (${label})` : ""}`
  })
  return [
    `Components (${nodes.length}):`,
    ...nodeLines,
    `Connections (${edges.length}):`,
    ...(edgeLines.length > 0 ? edgeLines : ["- none"]),
  ].join("\n")
}

/** The chat as a transcript, oldest first. */
export function describeChatForSpec(chatHistory: readonly AiChatMessage[]): string {
  if (chatHistory.length === 0) return "No chat messages."
  return [...chatHistory]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((message) => {
      const who =
        message.role === "assistant" ? "Ghost AI" : message.sender.name
      return `[${new Date(message.timestamp).toISOString()}] ${who}: ${message.content}`
    })
    .join("\n")
}

/** The user message: canvas plus chat. */
export function specPrompt(canvasDescription: string, chatTranscript: string): string {
  return `Architecture canvas:\n${canvasDescription}\n\nTeam chat:\n${chatTranscript}\n\nWrite the technical specification.`
}
