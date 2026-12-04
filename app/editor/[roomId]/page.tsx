import { AccessDenied } from "@/components/editor/access-denied"
import { WorkspaceShell } from "@/components/editor/workspace-shell"
import { getEditorProjects } from "@/lib/editor-projects"
import { getProjectAccess, requireIdentity } from "@/lib/project-access"

/** A project workspace. The canvas is not built yet: this is the layout shell. */
export default async function WorkspacePage({
  params,
}: PageProps<"/editor/[roomId]">) {
  const { roomId } = await params
  const identity = await requireIdentity()

  const access = await getProjectAccess(roomId, identity)
  if (!access) return <AccessDenied />

  const projects = await getEditorProjects(identity)
  return (
    <WorkspaceShell
      project={access.project}
      isOwner={access.role === "owner"}
      {...projects}
    />
  )
}
