"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"

import { Loader2, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { dialogPrimaryAction, EditorDialog } from "@/components/editor/editor-dialog"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  BUILD_PACK_LAYOUTS,
  BUILD_PACK_QUESTIONS,
  MAX_BUILD_PACK_ANSWER_LENGTH,
  type BuildPackAnswers,
  type BuildPackLayout,
  type BuildPackQuestion,
} from "@/lib/build-pack-input"
import { cn } from "@/lib/utils"

interface BuildPackDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The starting answers (spec 46: canvas, then the last pack); read on each open. */
  loadAnswers: () => Promise<BuildPackAnswers>
  /** Starts the run; resolves null when it started (the dialog then closes), else why not. */
  onGenerate: (answers: BuildPackAnswers) => Promise<string | null>
}

const layoutClass =
  "flex flex-1 flex-col items-start gap-0.5 rounded-xl border border-surface-border bg-elevated px-3 py-2 text-left outline-none transition-colors duration-(--duration-fast) hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-brand aria-checked:bg-accent-dim"

/**
 * The build pack questionnaire (spec 46): one screen on glass that scrolls
 * inside, like AI settings. Five optional questions (≤ 1 000 characters
 * each) and the required layout, prefilled; the model menu sits next to
 * Generate.
 */
export function BuildPackDialog({ open, onOpenChange, loadAnswers, onGenerate }: BuildPackDialogProps) {
  const t = useTranslations("buildPacks.dialog")
  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      // Never taller than the screen: the form scrolls inside the panel.
      contentClassName="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto scrollbar-thin gap-4 p-5 sm:p-6"
    >
      {/* Mounted on each open: the answers are read again. */}
      {open && (
        <BuildPackQuestionnaire
          loadAnswers={loadAnswers}
          onGenerate={async (answers) => {
            const failure = await onGenerate(answers)
            if (failure === null) onOpenChange(false)
            return failure
          }}
          onCancel={() => onOpenChange(false)}
        />
      )}
    </EditorDialog>
  )
}

interface QuestionnaireProps {
  loadAnswers: () => Promise<BuildPackAnswers>
  /** Resolves null when the run started, else why not. */
  onGenerate: (answers: BuildPackAnswers) => Promise<string | null>
  onCancel: () => void
}

function BuildPackQuestionnaire({ loadAnswers, onGenerate, onCancel }: QuestionnaireProps) {
  const tCommon = useTranslations("common")
  const [initial, setInitial] = useState<BuildPackAnswers | null>(null)

  useEffect(() => {
    let isCurrent = true
    void loadAnswers().then((answers) => {
      if (isCurrent) setInitial(answers)
    })
    return () => {
      isCurrent = false
    }
  }, [loadAnswers])

  if (!initial) {
    return (
      <p role="status" className="flex items-center gap-2 py-6 text-sm text-copy-muted">
        <Loader2 className="size-4 animate-spin" />
        {tCommon("loading")}
      </p>
    )
  }
  return <QuestionnaireForm initial={initial} onGenerate={onGenerate} onCancel={onCancel} />
}

function QuestionnaireForm({
  initial,
  onGenerate,
  onCancel,
}: Omit<QuestionnaireProps, "loadAnswers"> & { initial: BuildPackAnswers }) {
  const t = useTranslations("buildPacks.dialog")
  const tCommon = useTranslations("common")
  const [texts, setTexts] = useState<Record<BuildPackQuestion, string>>(() => {
    const start = {} as Record<BuildPackQuestion, string>
    for (const question of BUILD_PACK_QUESTIONS) start[question] = initial[question] ?? ""
    return start
  })
  const [layout, setLayout] = useState<BuildPackLayout>(initial.layout)
  const [isStarting, setIsStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const generateRef = useRef<HTMLButtonElement>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isStarting) return
    setIsStarting(true)
    setError(null)
    const answers: BuildPackAnswers = { layout }
    for (const question of BUILD_PACK_QUESTIONS) {
      const value = texts[question].trim()
      if (value) answers[question] = value
    }
    const failure = await onGenerate(answers)
    // On success the dialog closes and this form unmounts.
    if (failure !== null) {
      setError(failure)
      setIsStarting(false)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">
      {BUILD_PACK_QUESTIONS.map((question) => {
        const id = `build-pack-${question}`
        return (
          <div key={question} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={id} className="text-sm font-medium text-copy-primary">
                {t(`questions.${question}.label`)}
              </label>
              <span className="shrink-0 text-[11px] text-copy-faint">{t("optional")}</span>
            </div>
            <Textarea
              id={id}
              value={texts[question]}
              maxLength={MAX_BUILD_PACK_ANSWER_LENGTH}
              placeholder={t(`questions.${question}.placeholder`)}
              aria-describedby={`${id}-count`}
              onChange={(event) => setTexts((previous) => ({ ...previous, [question]: event.target.value }))}
              className="min-h-16 resize-y rounded-xl bg-elevated text-sm"
            />
            <span id={`${id}-count`} className="self-end text-[11px] text-copy-faint tabular-nums">
              {t("counter", { count: texts[question].length, max: MAX_BUILD_PACK_ANSWER_LENGTH })}
            </span>
          </div>
        )
      })}

      <div className="flex flex-col gap-2">
        <span id="build-pack-layout-label" className="kicker">
          {t("layout.label")}
        </span>
        <div role="radiogroup" aria-labelledby="build-pack-layout-label" className="flex flex-col gap-2 sm:flex-row">
          {BUILD_PACK_LAYOUTS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={layout === option}
              onClick={() => setLayout(option)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "ArrowDown" && event.key !== "ArrowUp") return
                event.preventDefault()
                const next = option === "split" ? "single" : "split"
                setLayout(next)
                const sibling = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-layout="${next}"]`)
                sibling?.focus()
              }}
              tabIndex={layout === option ? 0 : -1}
              data-layout={option}
              className={layoutClass}
            >
              <span className="text-sm font-medium text-copy-primary">{t(`layout.${option}.title`)}</span>
              <span className="text-xs text-copy-muted">{t(`layout.${option}.description`)}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
        {/* Model and effort of this pack (spec 45a). */}
        <AiModelMenu returnFocusRef={generateRef} side="top" className="-ml-1" />
        <div className="flex gap-2 sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel}>
            {tCommon("cancel")}
          </Button>
          <Button ref={generateRef} type="submit" disabled={isStarting} className={cn(dialogPrimaryAction)}>
            {isStarting ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {t("generate")}
          </Button>
        </div>
      </div>
    </form>
  )
}
