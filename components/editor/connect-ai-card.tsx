"use client"

import { KeyRound } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"

/**
 * "Connect your AI" (spec 45): shown in the AI sidebar instead of the
 * composer and the Generate button while the user has no AI connection.
 */
export function ConnectAiCard() {
  const t = useTranslations("aiSettings.connectCard")
  const { openSettings } = useAiConnection()

  return (
    <div className="m-3 flex flex-col gap-3 rounded-2xl border border-surface-border bg-subtle/60 p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand/12 text-brand-ink">
          <KeyRound aria-hidden className="size-4" />
        </span>
        <h3 className="text-sm font-semibold text-copy-primary">{t("title")}</h3>
      </div>
      <p className="text-sm text-copy-secondary">{t("body")}</p>
      <Button
        onClick={openSettings}
        className="self-start rounded-xl bg-brand text-on-brand hover:bg-brand/90"
      >
        {t("action")}
      </Button>
    </div>
  )
}
