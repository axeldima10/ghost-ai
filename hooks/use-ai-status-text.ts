"use client"

import { useCallback } from "react"

import { useFormatter, useTranslations } from "next-intl"

import type { AiStatusMessage, AiStatusValues } from "@/types/tasks"

// Status messages (the room's `ai-status-feed`, spec run metadata) carry a
// message code and values rather than a sentence, so each person reads them
// in their own language. Messages without a known code fall back to their
// English `text`, then to a generic line for their phase.

/** Design tally fields, in the order they are listed, with their message keys. */
const TALLY_PARTS = [
  ["nodesAdded", "componentsAdded"],
  ["nodesUpdated", "componentsUpdated"],
  ["nodesDeleted", "componentsRemoved"],
  ["edgesAdded", "connectionsAdded"],
  ["edgesDeleted", "connectionsRemoved"],
] as const

/** A count from the values, or 0 when it is missing or not a count. */
function countOf(values: AiStatusValues | undefined, key: string): number {
  const value = values?.[key]
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 0
}

/**
 * Describes a design run's changes ("3 components added and 2 connections
 * added"), or "" when nothing changed. Takes the tally fields of a status's
 * values or of a run's output.
 */
export function useDescribeTally(): (tally: AiStatusValues | undefined) => string {
  const t = useTranslations("ai.tally")
  const format = useFormatter()

  return useCallback(
    (tally) => {
      const parts = TALLY_PARTS.flatMap(([field, key]) => {
        const count = countOf(tally, field)
        return count > 0 ? [t(key, { count })] : []
      })
      return parts.length > 0 ? format.list(parts, { type: "conjunction" }) : ""
    },
    [t, format],
  )
}

/** Renders a status message in the current language. */
export function useAiStatusText(): (message: AiStatusMessage) => string {
  const t = useTranslations("ai.status")
  const describeTally = useDescribeTally()

  return useCallback(
    (message) => {
      const { code, values } = message
      if (!code) return message.text ?? t(`fallback.${message.kind}`)

      if (code === "designUpdating") {
        const changes = describeTally(values)
        return changes
          ? t("codes.designUpdating", { changes })
          : t("fallback.processing")
      }
      if (code === "designDone") {
        // The summary is the model's own words, in the language of whoever
        // started the run; it is shown as written.
        const changes = describeTally(values)
        const summary =
          typeof values?.summary === "string" ? values.summary : ""
        if (!changes) return summary || t("designDoneNoChanges")
        const done = t("codes.designDone", { changes })
        return summary ? `${done} ${summary}` : done
      }
      if (code === "designStarted") {
        const prompt = typeof values?.prompt === "string" ? values.prompt : ""
        return t("codes.designStarted", { prompt })
      }
      if (code === "designReading") {
        return t("codes.designReading", {
          nodes: countOf(values, "nodes"),
          edges: countOf(values, "edges"),
        })
      }
      return t(`codes.${code}`)
    },
    [t, describeTally],
  )
}
