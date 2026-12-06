"use client"

import { useTranslations } from "next-intl"

import {
  dialogDestructiveAction,
  EditorDialog,
} from "@/components/editor/editor-dialog"
import { Button } from "@/components/ui/button"

/** What to do with a zone that holds something: keep its content or not. */
export type ZoneDeleteChoice = "zone" | "everything"

export interface ZoneDeleteRequest {
  /** How many items they hold (at any depth) that were not chosen themselves. */
  items: number
  /** The answer; null when the deletion is cancelled. */
  resolve: (choice: ZoneDeleteChoice | null) => void
}

/**
 * Asks, when a deleted zone still holds items (spec 40): "Delete the zone
 * only, or everything inside?". Deleting only the zone keeps its items where
 * they are; both can be undone.
 */
export function ZoneDeleteDialog({ request }: { request: ZoneDeleteRequest | null }) {
  const t = useTranslations("canvas.zone.delete")
  const items = request?.items ?? 0

  return (
    <EditorDialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) request?.resolve(null)
      }}
      title={t("title")}
      description={t("description", { items })}
      footer={
        <>
          <Button variant="outline" onClick={() => request?.resolve(null)}>
            {t("cancel")}
          </Button>
          <Button variant="outline" onClick={() => request?.resolve("zone")}>
            {t("zoneOnly")}
          </Button>
          <Button
            className={dialogDestructiveAction}
            onClick={() => request?.resolve("everything")}
          >
            {t("everything")}
          </Button>
        </>
      }
    />
  )
}
