import { EditorHome } from "@/components/editor/editor-home"
import { EditorShell } from "@/components/editor/editor-shell"
import { getEditorProjects } from "@/lib/editor-projects"
import { requireIdentity } from "@/lib/project-access"

export default async function EditorPage() {
  const identity = await requireIdentity()
  const projects = await getEditorProjects(identity)

  return (
    <EditorShell {...projects}>
      <EditorHome />
    </EditorShell>
  )
}
