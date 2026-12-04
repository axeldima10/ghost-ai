import { EditorHome } from "@/components/editor/editor-home"
import { EditorShell } from "@/components/editor/editor-shell"
import { getEditorProjects } from "@/lib/editor-projects"

export default async function EditorPage() {
  const projects = await getEditorProjects()

  return (
    <EditorShell {...projects}>
      <EditorHome />
    </EditorShell>
  )
}
