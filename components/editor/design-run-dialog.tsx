"use client"

import { useRef, useState, type FormEvent } from "react"

import { Loader2, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { dialogPrimaryAction, EditorDialog } from "@/components/editor/editor-dialog"
import { useProjectDesigns, type ProjectDesigns } from "@/components/editor/project-designs"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { LLD_RUN_MODES, type LldRunMode } from "@/lib/lld/input"
import { LLD_LIMITS } from "@/lib/lld/schema"
import { lldModelCalls } from "@/lib/lld/selection"
import { cn } from "@/lib/utils"

const optionClass =
  "flex flex-col items-start gap-0.5 rounded-xl border border-surface-border bg-elevated px-3 py-2 text-left outline-none transition-colors duration-(--duration-fast) hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-brand aria-checked:bg-accent-dim disabled:opacity-50"

/** How many components each mode would design now (the route decides again). */
function countsByMode(designs: ProjectDesigns): Record<LldRunMode, number> {
  let missing = 0
  let stale = 0
  for (const component of designs.designable) {
    const state = designs.statusOf(component.id).state
    if (state === "none") missing += 1
    else if (state === "stale") stale += 1
  }
  return { missing, outdated: missing + stale, all: designs.designable.length }
}

/**
 * "Design components…" (spec 53): missing, missing and out of date, or
 * all; the number of model calls it will make on the user's key (decision
 * L3); an optional instruction; the model menu next to Design.
 */
export function DesignRunDialog() {
  const designs = useProjectDesigns()
  const t = useTranslations("designs.dialog")
  if (!designs) return null
  return (
    <EditorDialog
      open={designs.isDialogOpen}
      onOpenChange={designs.setDialogOpen}
      title={t("title")}
      description={t("description")}
      contentClassName="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto scrollbar-thin gap-4 p-5 sm:p-6"
    >
      {designs.isDialogOpen ? <DesignRunForm designs={designs} /> : null}
    </EditorDialog>
  )
}

function DesignRunForm({ designs }: { designs: ProjectDesigns }) {
  const t = useTranslations("designs.dialog")
  const tCommon = useTranslations("common")
  const counts = countsByMode(designs)
  const [mode, setMode] = useState<LldRunMode>(counts.missing > 0 ? "missing" : counts.outdated > 0 ? "outdated" : "all")
  const [instruction, setInstruction] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const submitRef = useRef<HTMLButtonElement>(null)
  const count = counts[mode]
  const hasDesigns = designs.list.components.length > 0
  const tooMany = count > LLD_LIMITS.componentsPerRun

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (count === 0 || tooMany) return
    setIsStarting(true)
    setError(null)
    const failure = await designs.startRun({ mode, instruction })
    setIsStarting(false)
    if (failure === null) designs.setDialogOpen(false)
    else setError(failure)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div role="radiogroup" aria-label={t("modeLabel")} className="flex flex-col gap-2">
        {LLD_RUN_MODES.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={mode === option}
            tabIndex={mode === option ? 0 : -1}
            data-mode={option}
            onClick={() => setMode(option)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0
              if (step === 0) return
              event.preventDefault()
              const index = LLD_RUN_MODES.indexOf(option)
              const next = LLD_RUN_MODES[(index + step + LLD_RUN_MODES.length) % LLD_RUN_MODES.length]
              setMode(next)
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus()
            }}
            className={optionClass}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className="text-sm font-medium text-copy-primary">{t(`modes.${option}.title`)}</span>
              <span className="text-xs text-copy-muted tabular-nums">{t("componentCount", { count: counts[option] })}</span>
            </span>
            <span className="text-xs text-copy-muted">{t(`modes.${option}.description`)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="design-run-instruction" className="text-sm font-medium text-copy-primary">
          {t("instructionLabel")}
        </label>
        <Textarea
          id="design-run-instruction"
          value={instruction}
          maxLength={LLD_LIMITS.instruction}
          placeholder={t("instructionPlaceholder")}
          onChange={(event) => setInstruction(event.target.value)}
          className="min-h-14 resize-y rounded-xl bg-elevated text-sm"
        />
        <span className="self-end text-[11px] text-copy-faint tabular-nums">
          {t("counter", { count: instruction.length, max: LLD_LIMITS.instruction })}
        </span>
      </div>

      <p role="status" className={cn("text-xs", tooMany || count === 0 ? "text-warning" : "text-copy-secondary")}>
        {count === 0
          ? t("nothing")
          : tooMany
            ? t("tooMany", { max: LLD_LIMITS.componentsPerRun })
            : t("calls", { count, calls: lldModelCalls(count, hasDesigns) })}
      </p>

      {error ? (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <AiModelMenu returnFocusRef={submitRef} side="top" className="-ml-1" />
        <div className="flex gap-2 sm:justify-end">
          <Button type="button" variant="outline" onClick={() => designs.setDialogOpen(false)}>
            {tCommon("cancel")}
          </Button>
          <Button
            ref={submitRef}
            type="submit"
            disabled={isStarting || count === 0 || tooMany || designs.run.isRunning}
            className={dialogPrimaryAction}
          >
            {isStarting ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {t("start")}
          </Button>
        </div>
      </div>
    </form>
  )
}
