"use client"

import { useCallback } from "react"

import { useTranslations } from "next-intl"

import { localizeTemplate, type CanvasTemplate } from "@/lib/starter-templates"
import type { CanvasSnapshot } from "@/types/canvas"

/**
 * Returns a function that turns a starter template into canvas content in
 * the user's language (its text comes from
 * `editor.templates.items.<messageKey>.canvas`).
 */
export function useLocalizeTemplate(): (template: CanvasTemplate) => CanvasSnapshot {
  const t = useTranslations("editor.templates.items")

  return useCallback(
    (template: CanvasTemplate) => {
      // Canvas keys are data in the template files, not literals next-intl
      // can type-check; `npm run canvas:check` checks every one exists in
      // both languages.
      const translate = t as unknown as (key: string, values: Record<string, string>) => string
      return localizeTemplate(template, (key, values) =>
        translate(`${template.messageKey}.canvas.${key}`, values),
      )
    },
    [t],
  )
}
