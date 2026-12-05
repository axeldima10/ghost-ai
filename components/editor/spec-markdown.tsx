import type { ComponentPropsWithoutRef, ElementType } from "react"
import Markdown, { type Components, type ExtraProps } from "react-markdown"
import remarkGfm from "remark-gfm"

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

/** A generated spec rendered as Markdown (GitHub-flavored: tables, task lists). */
export function SpecMarkdown({ markdown }: { markdown: string }) {
  return (
    <div className="text-sm text-copy-secondary">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </Markdown>
    </div>
  )
}
