import { notFound } from "next/navigation"

import { EditorShell } from "@/components/editor/editor-shell"
import { getEditorProject, getEditorProjects } from "@/lib/editor-projects"

/** A project workspace. The canvas is not built yet: this is a placeholder. */
export default async function WorkspacePage({
  params,
}: PageProps<"/editor/[projectId]">) {
  const { projectId } = await params
  const [project, projects] = await Promise.all([
    getEditorProject(projectId),
    getEditorProjects(),
  ])
  if (!project) notFound()

  return (
    <EditorShell {...projects}>
      <div className="flex h-full items-center justify-center px-6 text-center">
        <h1 className="truncate text-lg font-medium text-copy-secondary">
          {project.name}
        </h1>
      </div>
    </EditorShell>
  )
}
