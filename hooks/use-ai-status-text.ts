"use client"

import { useCallback } from "react"

import { useFormatter, useTranslations } from "next-intl"

import type { AiStatusMessage } from "@/types/tasks"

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
  ["edgesUpdated", "connectionsUpdated"],
  ["edgesDeleted", "connectionsRemoved"],
  ["zonesAdded", "zonesAdded"],
  ["notesAdded", "notesAdded"],
] as const

/**
 * What a design run's final review could not fix (spec 41), in the order
 * they are listed, with their message keys.
 */
const ISSUE_PARTS = [
  ["unlabeledEdges", "unlabeledEdges"],
  ["vagueLabels", "vagueLabels"],
  ["overlaps", "overlaps"],
  ["zoneConflicts", "zoneConflicts"],
  ["overlappingLines", "overlappingLines"],
] as const

/**
 * Status values, or a run's output: only the count fields named here are
 * read, so other fields (an output's summary and issues) are ignored.
 */
type CountFields = Readonly<Record<string, unknown>>

/** A count from the values, or 0 when it is missing or not a count. */
function countOf(values: CountFields | undefined, key: string): number {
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
export function useDescribeTally(): (tally: CountFields | undefined) => string {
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

/**
 * Lists what a design run's review left to check ("To check: 1 connection
 * without an action."), or "" when it left nothing. Takes the issue fields
 * of a status's values or of a run's output issues.
 */
export function useDescribeDesignIssues(): (
  issues: CountFields | undefined,
) => string {
  const t = useTranslations("ai.issues")
  const format = useFormatter()

  return useCallback(
    (issues) => {
      const parts = ISSUE_PARTS.flatMap(([field, key]) => {
        const count = countOf(issues, field)
        return count > 0 ? [t(key, { count })] : []
      })
      return parts.length > 0
        ? t("toCheck", { issues: format.list(parts, { type: "conjunction" }) })
        : ""
    },
    [t, format],
  )
}

/** Renders a status message in the current language. */
export function useAiStatusText(): (message: AiStatusMessage) => string {
  const t = useTranslations("ai.status")
  const describeTally = useDescribeTally()
  const describeIssues = useDescribeDesignIssues()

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
        const issues = describeIssues(values)
        const done = changes
          ? [t("codes.designDone", { changes }), summary]
          : [summary || t("designDoneNoChanges")]
        return [...done, issues].filter(Boolean).join(" ")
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
      if (code === "buildPackWriting") {
        // `done` files written of `total`: the one being written is the next.
        const total = countOf(values, "total")
        if (total === 0) return t("fallback.processing")
        return t("codes.buildPackWriting", {
          current: Math.min(countOf(values, "done") + 1, total),
          total,
        })
      }
      if (code === "lldWriting") {
        // `done` components designed of `total`: the one being designed is the next (spec 53).
        const total = countOf(values, "total")
        if (total === 0) return t("fallback.processing")
        return t("codes.lldWriting", {
          current: Math.min(countOf(values, "done") + 1, total),
          total,
          name: typeof values?.name === "string" ? values.name : "",
        })
      }
      if (code === "lldReady") {
        const designed = countOf(values, "designed")
        const failed = countOf(values, "failed")
        return failed > 0
          ? t("codes.lldReadyPartial", { designed, failed })
          : t("codes.lldReady", { designed })
      }
      if (code === "lldSaved") {
        return t("codes.lldSaved", { name: typeof values?.name === "string" ? values.name : "" })
      }
      return t(`codes.${code}`)
    },
    [t, describeTally, describeIssues],
  )
}
