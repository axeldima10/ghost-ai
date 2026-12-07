"use client"

import type { CSSProperties } from "react"

import { Users } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { TemplatePreview } from "@/components/editor/template-preview"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useLocalDateFormat } from "@/hooks/use-local-date-format"
import { useProjectPreview } from "@/hooks/use-project-preview"
import { workspacePath } from "@/lib/editor-routes"
import { getInitials } from "@/lib/initials"
import type { Collaborator } from "@/types/collaborator"
import type { ProjectSummary } from "@/types/project"

/** Cards shown; each loads its own preview, so keep the number small. */
const MAX_RECENT = 6
/** Avatars before "+N". */
const MAX_AVATARS = 3

interface RecentProject extends ProjectSummary {
  isShared: boolean
}

/** Owned and shared projects, most recently edited first. */
function recentProjects(
  owned: ProjectSummary[],
  shared: ProjectSummary[],
): RecentProject[] {
  return [
    ...owned.map((project) => ({ ...project, isShared: false })),
    ...shared.map((project) => ({ ...project, isShared: true })),
  ]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, MAX_RECENT)
}

interface RecentProjectsProps {
  ownedProjects: ProjectSummary[]
  sharedProjects: ProjectSummary[]
  staggerFrom?: number
}

export function RecentProjects({
  ownedProjects,
  sharedProjects,
  staggerFrom = 0,
}: RecentProjectsProps) {
  const t = useTranslations("home.recent")
  const projects = recentProjects(ownedProjects, sharedProjects)

  return (
    <section aria-labelledby="recent-projects" className="flex flex-col gap-3">
      <h2 id="recent-projects" className="kicker">
        {t("title")}
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((project, index) => (
          <li key={project.id}>
            <ProjectCard project={project} stagger={staggerFrom + index} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProjectCard({
  project,
  stagger,
}: {
  project: RecentProject
  stagger: number
}) {
  const t = useTranslations("home.recent")
  const dateFormat = useLocalDateFormat()
  const { canvas, collaborators } = useProjectPreview(project.id)
  const updatedAt = new Date(project.updatedAt)

  return (
    <Link
      href={workspacePath(project.id)}
      className="card-lift enter surface flex flex-col gap-3 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      style={{ "--stagger": stagger } as CSSProperties}
    >
      {canvas.status === "loading" ? (
        <div
          role="status"
          aria-label={t("loading")}
          className="skeleton aspect-[16/9] w-full rounded-xl"
        />
      ) : canvas.status === "ready" && canvas.value && canvas.value.nodes.length > 0 ? (
        <TemplatePreview
          diagram={canvas.value}
          label={t("preview", { name: project.name })}
        />
      ) : (
        <div className="flex aspect-[16/9] w-full items-center justify-center rounded-xl border border-surface-border bg-page text-xs text-copy-muted">
          {canvas.status === "error" ? t("previewFailed") : t("emptyCanvas")}
        </div>
      )}

      <div className="flex items-end justify-between gap-3 px-0.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-sm font-medium text-copy-primary">
            {project.name}
          </h3>
          <p className="flex items-center gap-1.5 text-xs text-copy-muted">
            <time
              dateTime={project.updatedAt}
              title={dateFormat.fullDateTime(updatedAt)}
              suppressHydrationWarning
            >
              {t("edited", { time: dateFormat.relative(updatedAt) })}
            </time>
            {project.isShared && (
              <>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <Users aria-hidden className="size-3" />
                  {t("shared")}
                </span>
              </>
            )}
          </p>
        </div>
        {collaborators.status === "loading" ? (
          <div className="flex -space-x-1.5" aria-hidden>
            <span className="skeleton size-6 rounded-full" />
            <span className="skeleton size-6 rounded-full" />
          </div>
        ) : collaborators.status === "ready" && collaborators.value.length > 0 ? (
          <AvatarStack collaborators={collaborators.value} />
        ) : null}
      </div>
    </Link>
  )
}

function AvatarStack({ collaborators }: { collaborators: Collaborator[] }) {
  const t = useTranslations("home.recent")
  const shown = collaborators.slice(0, MAX_AVATARS)
  const more = collaborators.length - shown.length

  return (
    <div
      role="img"
      aria-label={t("collaborators", { count: collaborators.length })}
      className="flex shrink-0 -space-x-1.5"
    >
      {shown.map((collaborator) => {
        const name = collaborator.name ?? collaborator.email
        return (
          <Avatar
            key={collaborator.id}
            size="sm"
            title={name}
            className="ring-2 ring-surface"
          >
            {collaborator.imageUrl && <AvatarImage src={collaborator.imageUrl} alt="" />}
            <AvatarFallback className="bg-subtle text-[0.6rem] font-semibold text-copy-secondary">
              {getInitials(name)}
            </AvatarFallback>
          </Avatar>
        )
      })}
      {more > 0 && (
        <span className="tabular flex size-6 items-center justify-center rounded-full bg-subtle text-[0.6rem] font-semibold text-copy-secondary ring-2 ring-surface">
          {t("moreCollaborators", { count: more })}
        </span>
      )}
    </div>
  )
}
