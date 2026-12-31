"use client"

import { useRef } from "react"

import { FileText, RefreshCw, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { DesignStatusLine } from "@/components/editor/design-status"
import { PropertySection } from "@/components/editor/property-controls"
import { useProjectDesigns } from "@/components/editor/project-designs"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"
import { designTypeOf } from "@/lib/lld/schema"
import { isComponentKind } from "@/lib/node-details"
import type { ComponentNode } from "@/types/canvas"

/** Whether a component gets the section: not people (`user`, `admin`). */
export function hasDesignSection(node: ComponentNode): boolean {
  return !isComponentKind(node.data.kind) || designTypeOf(node.data.kind) !== null
}

/**
 * The properties panel's "Low-level design" section (spec 53), for one
 * selected component: its status (with what changed when out of date),
 * Design, or Open and Redesign, and the model menu. People (`user`,
 * `admin`) get none; a kind-less shape is asked for a type first.
 */
export function DesignProperties({ node }: { node: ComponentNode }) {
  const t = useTranslations("designs.properties")
  const designs = useProjectDesigns()
  const { isDisconnected } = useAiConnection()
  const designRef = useRef<HTMLButtonElement>(null)
  if (!designs || !hasDesignSection(node)) return null

  const kind = isComponentKind(node.data.kind) ? node.data.kind : null

  const status = designs.statusOf(node.id)
  const isRunning = designs.run.isRunning
  const start = () => designs.design({ mode: "all", nodeIds: [node.id] })

  return (
    <PropertySection title={t("title")}>
      {!kind ? (
        <p className="text-xs text-copy-muted">{t("noType")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <DesignStatusLine status={status} showChanges />
          {status.summary ? (
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => designs.openDesign(node.id)}>
                <FileText />
                {t("open")}
              </Button>
              <Button
                ref={designRef}
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={isRunning}
                onClick={start}
              >
                <RefreshCw />
                {t("redesign")}
              </Button>
            </div>
          ) : (
            <Button ref={designRef} variant="outline" size="sm" disabled={isRunning} onClick={start}>
              <Sparkles />
              {status.state === "designing" ? t("designing") : t("design")}
            </Button>
          )}
          {isDisconnected ? null : <AiModelMenu returnFocusRef={designRef} side="bottom" className="-ml-1" />}
          {designs.run.error && !isRunning ? (
            <p role="alert" className="text-xs text-error">
              {designs.run.error}
            </p>
          ) : null}
        </div>
      )}
    </PropertySection>
  )
}
