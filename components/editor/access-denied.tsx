import { ArrowLeft, Lock } from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { EDITOR_HOME_PATH } from "@/lib/editor-routes"

/** Shown for projects that do not exist or that the user cannot open. */
export function AccessDenied() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-page px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl border border-surface-border bg-surface text-copy-muted">
        <Lock className="size-8" />
      </div>
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-2xl font-semibold text-copy-primary">
          You can&apos;t open this project
        </h1>
        <p className="text-copy-muted">
          It doesn&apos;t exist, or it hasn&apos;t been shared with you.
        </p>
      </div>
      <Link
        href={EDITOR_HOME_PATH}
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        <ArrowLeft />
        Back to projects
      </Link>
    </main>
  )
}
