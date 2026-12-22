import { getTranslations } from "next-intl/server"

import { EditorHome } from "@/components/editor/editor-home"
import { EditorShell } from "@/components/editor/editor-shell"
import { getEditorProjects } from "@/lib/editor-projects"
import { getCurrentFirstName, requireIdentity } from "@/lib/project-access"

export default async function EditorPage() {
  const identity = await requireIdentity()
  const [projects, firstName, t] = await Promise.all([
    getEditorProjects(identity),
    getCurrentFirstName(),
    getTranslations("home"),
  ])

  return (
    <EditorShell {...projects} title={t("pageTitle")} reflowWithSidebar>
      <EditorHome {...projects} firstName={firstName} />
    </EditorShell>
  )
}
