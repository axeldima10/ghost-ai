import { AccessDenied } from "@/components/editor/access-denied"
import { WorkspaceShell } from "@/components/editor/workspace-shell"
import { AiConnectionProvider } from "@/components/shell/ai-connection-provider"
import { getProjectAccess, requireIdentity } from "@/lib/project-access"

/** A project workspace: the full-screen canvas with floating chrome. */
export default async function WorkspacePage({
  params,
}: PageProps<"/editor/[roomId]">) {
  const { roomId } = await params
  const identity = await requireIdentity()

  const access = await getProjectAccess(roomId, identity)
  if (!access) return <AccessDenied />

  return (
    // The signed-in user's own AI connection (spec 45): runs use their key.
    <AiConnectionProvider>
      <WorkspaceShell
        project={access.project}
        isOwner={access.role === "owner"}
      />
    </AiConnectionProvider>
  )
}
