"use client"

import { useEffect, useEffectEvent } from "react"

import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { useProjectActionsContext } from "@/components/editor/project-actions-context"
import { workspacePath } from "@/lib/editor-routes"
import { savePendingStart, takeLandingTemplate } from "@/lib/pending-start"
import { ownsProject, postProject } from "@/lib/project-create"
import { createRoomSuffix, toProjectRoomId } from "@/lib/project-slug"
import { templateOf, type CanvasTemplate } from "@/lib/starter-templates"

/**
 * Opens the template picked on the public home page before signing up
 * (spec 52): creates a project named after it and goes to its workspace,
 * which imports the template (`PendingStart`). If that fails, the Create
 * dialog opens with the same choice. Does nothing otherwise.
 */
export function useLandingTemplate(): void {
  const t = useTranslations()
  const router = useRouter()
  const { openCreate } = useProjectActionsContext()

  const openTemplate = useEffectEvent(async (template: CanvasTemplate) => {
    const name = t(`editor.templates.items.${template.messageKey}.name`)
    const roomId = toProjectRoomId(name, createRoomSuffix())
    const toastId = toast.loading(t("home.openingTemplate", { name }))
    try {
      // A create whose answer was lost may have worked: check before giving up.
      const projectId = await postProject(name, roomId).catch(async (error: unknown) => {
        if (await ownsProject(roomId)) return roomId
        throw error
      })
      savePendingStart(projectId, { kind: "template", templateId: template.id })
      router.push(workspacePath(projectId))
    } catch {
      openCreate({ name, templateId: template.id })
    } finally {
      toast.dismiss(toastId)
    }
  })

  useEffect(() => {
    const templateId = takeLandingTemplate()
    const template = templateId ? templateOf(templateId) : undefined
    if (template) void openTemplate(template)
  }, [])
}
