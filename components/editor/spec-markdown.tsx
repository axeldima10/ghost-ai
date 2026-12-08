import type { ComponentPropsWithoutRef, ElementType } from "react"
import Markdown, { type Components, type ExtraProps } from "react-markdown"
import remarkGfm from "remark-gfm"

import { isToDefineText } from "@/lib/build-pack-plan"
import { cn } from "@/lib/utils"

/**
 * A Markdown element with fixed classes. Drops react-markdown's `node` prop
 * (it would land on the DOM element) and keeps classes it sets, such as a code
 * block's `language-*`.
 */
function styled<T extends ElementType>(Tag: T, classes: string) {
  function StyledElement({
    node,
    className,
    ...props
  }: ComponentPropsWithoutRef<T> & ExtraProps & { className?: string }) {
    void node
    const Element = Tag as ElementType
    return <Element className={cn(classes, className)} {...props} />
  }
  return StyledElement
}

/**
 * Element styles for a rendered spec, in the palette tokens (no typography
 * plugin). Raw HTML in the Markdown is not rendered.
 */
const components: Components = {
  h1: styled("h1", "mt-6 mb-3 text-xl font-semibold text-copy-primary first:mt-0"),
  h2: styled(
    "h2",
    "mt-6 mb-3 border-b border-surface-border pb-1 text-lg font-semibold text-copy-primary first:mt-0",
  ),
  h3: styled("h3", "mt-5 mb-2 text-base font-semibold text-copy-primary first:mt-0"),
  h4: styled("h4", "mt-4 mb-2 text-sm font-semibold text-copy-primary first:mt-0"),
  p: styled("p", "my-3 leading-relaxed"),
  a: ({ node, className, ...props }) => {
    void node
    return (
      <a
        className={cn("text-brand underline underline-offset-3 hover:opacity-80", className)}
        target="_blank"
        rel="noopener noreferrer"
        {...props}
      />
    )
  },
  ul: styled("ul", "my-3 list-disc space-y-1 pl-5"),
  ol: styled("ol", "my-3 list-decimal space-y-1 pl-5"),
  li: styled("li", "leading-relaxed"),
  strong: styled("strong", "font-semibold text-copy-primary"),
  blockquote: styled("blockquote", "my-3 border-l-2 border-ai pl-3 text-copy-muted"),
  hr: styled("hr", "my-6 border-surface-border"),
  pre: styled(
    "pre",
    "my-3 overflow-x-auto rounded-xl border border-surface-border bg-page p-3 font-mono text-xs leading-relaxed [&_code]:bg-transparent [&_code]:p-0",
  ),
  code: styled("code", "rounded bg-subtle px-1 py-0.5 font-mono text-xs text-copy-primary"),
  table: ({ node, className, ...props }) => {
    void node
    return (
      <div className="my-3 overflow-x-auto">
        <table
          className={cn("w-full border-collapse text-left text-xs", className)}
          {...props}
        />
      </div>
    )
  },
  th: styled(
    "th",
    "border border-surface-border bg-subtle px-2 py-1.5 font-medium text-copy-primary",
  ),
  td: styled("td", "border border-surface-border px-2 py-1.5 align-top"),
}

/** The text of a rendered element (hast), for the "To define" check. */
function textOf(node: ExtraProps["node"]): string {
  if (!node) return ""
  let text = ""
  const visit = (child: { type: string; value?: string; children?: unknown[] }) => {
    if (child.type === "text") text += child.value ?? ""
    for (const grandchild of child.children ?? []) {
      visit(grandchild as { type: string; value?: string; children?: unknown[] })
    }
  }
  visit(node as unknown as { type: string; children?: unknown[] })
  return text
}

/** Marks a "To define" line (spec 46) with the warning tint. */
const toDefineClass = "rounded-md bg-warning/15 px-1.5 py-0.5 text-copy-primary ring-1 ring-warning/30"

/**
 * Paragraphs and list items that start with "To define:" (or "À définir :")
 * get `toDefineClass`, for build pack previews.
 */
function highlighted(Tag: "p" | "li", classes: string) {
  function HighlightedElement({
    node,
    className,
    ...props
  }: ComponentPropsWithoutRef<typeof Tag> & ExtraProps) {
    const isToDefine = isToDefineText(textOf(node))
    const Element = Tag as ElementType
    return (
      <Element
        className={cn(classes, isToDefine && toDefineClass, className)}
        data-to-define={isToDefine ? "" : undefined}
        {...props}
      />
    )
  }
  return HighlightedElement
}

const buildPackComponents: Components = {
  ...components,
  p: highlighted("p", "my-3 leading-relaxed"),
  li: highlighted("li", "leading-relaxed"),
}

interface SpecMarkdownProps {
  markdown: string
  /** Highlight "To define" lines (build pack previews, spec 46). */
  highlightToDefine?: boolean
}

/** A generated spec rendered as Markdown (GitHub-flavored: tables, task lists). */
export function SpecMarkdown({ markdown, highlightToDefine = false }: SpecMarkdownProps) {
  return (
    <div className="text-sm text-copy-secondary">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={highlightToDefine ? buildPackComponents : components}
      >
        {markdown}
      </Markdown>
    </div>
  )
}
