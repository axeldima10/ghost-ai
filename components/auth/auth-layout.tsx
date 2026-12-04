import type { ReactNode } from "react"

import { Ghost } from "lucide-react"

const features = [
  "Describe a system in plain English",
  "AI maps it onto a shared canvas",
  "Refine the architecture with collaborators",
  "Generate a Markdown technical spec",
]

interface AuthLayoutProps {
  children: ReactNode
}

/** Two-panel auth layout: product summary on large screens, form only below. */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-1 bg-page">
      <aside className="hidden w-full max-w-md flex-col justify-center gap-8 border-r border-surface-border bg-surface px-12 lg:flex">
        <div className="flex items-center gap-2 text-copy-primary">
          <Ghost className="size-5 text-brand" aria-hidden />
          <span className="text-sm font-semibold tracking-tight">Ghost AI</span>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold text-copy-primary">
            Design systems together, with AI.
          </h1>
          <p className="text-sm text-copy-muted">
            A real-time collaborative workspace for system design.
          </p>
        </div>
        <ul className="flex flex-col gap-2 text-sm text-copy-secondary">
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </aside>
      <main className="flex flex-1 items-center justify-center p-6">
        {children}
      </main>
    </div>
  )
}
