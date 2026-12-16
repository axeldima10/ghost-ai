"use client"

import { useRef, useState, type KeyboardEvent, type RefObject } from "react"

import { ChevronDown, CircleAlert, Loader2, Plus } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  AI_PROVIDER_INFO,
  aiModelEfforts,
  aiModelName,
  aiModelOf,
  connectionModelIds,
  isAiEffort,
  MAX_SAVED_AI_MODELS,
} from "@/lib/ai-providers"
import { cn } from "@/lib/utils"

/** Failure codes the add field words (`aiModelMenu.addErrors.*`); others read as `unknown`. */
const ADD_ERRORS = ["invalid_model", "too_many_models", "network"] as const

function addErrorKey(failure: string): (typeof ADD_ERRORS)[number] | "unknown" {
  return (ADD_ERRORS as readonly string[]).includes(failure)
    ? (failure as (typeof ADD_ERRORS)[number])
    : "unknown"
}

interface AiModelMenuProps {
  /** Where focus goes after a pick (the composer); the trigger when absent. */
  returnFocusRef?: RefObject<HTMLElement | null>
  /** Which side the list opens on. */
  side?: "top" | "bottom"
  align?: "start" | "end"
  className?: string
}

const itemClass = "gap-2 rounded-lg px-2 py-1.5"

/**
 * "{model} · {effort}" (spec 45a): picks the model and effort of the next
 * runs, among the models the user's own connection offers (the provider's
 * curated models, or the saved OpenAI-compatible IDs plus "Add a model ID").
 * The key is never asked again. Nothing is shown without a connection.
 * Keyboard: reachable by Tab, arrows move, Enter picks, Escape closes.
 */
export function AiModelMenu({
  returnFocusRef,
  side = "top",
  align = "start",
  className,
}: AiModelMenuProps) {
  const t = useTranslations("aiModelMenu")
  const tSettings = useTranslations("aiSettings")
  const { state, choice, setChoice, addModel } = useAiConnection()
  const connection = state.status === "ready" ? state.connection : null
  const [isAdding, setIsAdding] = useState(false)
  /** Read by `finalFocus` while the menu closes (state would be stale). */
  const isAddingRef = useRef(false)

  if (!connection || !choice) return null

  const isCompatible = connection.provider === "openai-compatible"
  const modelIds = connectionModelIds(connection)
  const efforts = aiModelEfforts(connection.provider, choice.modelId)
  const model = aiModelName(connection.provider, choice.modelId)
  const effort = choice.effort ? t(`efforts.${choice.effort}`) : null

  function startAdding() {
    isAddingRef.current = true
    setIsAdding(true)
  }

  function stopAdding() {
    isAddingRef.current = false
    setIsAdding(false)
    returnFocusRef?.current?.focus()
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={
                effort ? t("triggerLabel", { model, effort }) : t("triggerLabelNoEffort", { model })
              }
              className="h-7 max-w-full min-w-0 gap-1 self-start rounded-lg px-2 text-xs font-medium text-copy-secondary hover:text-copy-primary"
            />
          }
        >
          <span className="truncate">{effort ? `${model} · ${effort}` : model}</span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={side}
          align={align}
          finalFocus={() => (isAddingRef.current ? false : (returnFocusRef?.current ?? true))}
          className="glass-strong bg-glass-strong w-auto max-w-80 min-w-60 rounded-xl p-1 shadow-glass ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="kicker px-2">{t("model")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={choice.modelId}
              onValueChange={(value: string) => setChoice({ modelId: value, effort: choice.effort })}
            >
              {modelIds.map((id) => {
                const curated = aiModelOf(connection.provider, id)
                return (
                  <DropdownMenuRadioItem key={id} value={id} closeOnClick className={itemClass}>
                    <span className={cn("min-w-0 flex-1 truncate", !curated && "font-mono text-xs")}>
                      {curated?.name ?? id}
                    </span>
                    {curated?.recommended && (
                      <span className="rounded-full bg-brand/12 px-1.5 py-0.5 text-[0.65rem] font-semibold text-brand-ink">
                        {tSettings("recommended")}
                      </span>
                    )}
                    {curated?.tested && (
                      <span className="rounded-full bg-success-soft px-1.5 py-0.5 text-[0.65rem] font-semibold text-success">
                        {tSettings("tested")}
                      </span>
                    )}
                  </DropdownMenuRadioItem>
                )
              })}
            </DropdownMenuRadioGroup>
            {!isCompatible && (
              <p className="px-2 pt-1 pb-1.5 text-xs whitespace-normal text-copy-muted">
                {tSettings("recommendedHint")}
              </p>
            )}
            {isCompatible && modelIds.length < MAX_SAVED_AI_MODELS && (
              <DropdownMenuItem onClick={startAdding} className={itemClass}>
                <Plus aria-hidden />
                {t("addModel")}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          {efforts.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="kicker px-2">
                  {isCompatible ? t("effortIfSupported") : t("effort")}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={choice.effort ?? ""}
                  onValueChange={(value: string) => {
                    if (isAiEffort(value)) setChoice({ modelId: choice.modelId, effort: value })
                  }}
                >
                  {efforts.map((level) => (
                    <DropdownMenuRadioItem key={level} value={level} closeOnClick className={itemClass}>
                      {t(`efforts.${level}`)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {isAdding && (
        <AddModelField
          providerName={AI_PROVIDER_INFO[connection.provider].name}
          onAdd={addModel}
          onDone={stopAdding}
        />
      )}
    </div>
  )
}

/**
 * "Add a model ID" (OpenAI-compatible): saves the typed ID to the
 * connection (no test, no key) and picks it. Enter adds, Escape cancels.
 */
function AddModelField({
  providerName,
  onAdd,
  onDone,
}: {
  providerName: string
  onAdd: (modelId: string) => Promise<string | null>
  onDone: () => void
}) {
  const t = useTranslations("aiModelMenu")
  const tCommon = useTranslations("common")
  const [value, setValue] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const id = value.trim()

  async function add() {
    if (!id || /\s/.test(id) || isSaving) {
      if (id) setFailure("invalid_model")
      return
    }
    setIsSaving(true)
    setFailure(null)
    const result = await onAdd(id)
    setIsSaving(false)
    if (result) {
      setFailure(result)
      return
    }
    onDone()
  }

  // Rendered inside the composer's form on some pages: Enter must add here,
  // never submit that form, and Escape must not reach dialogs around it.
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onDone()
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void add()
    }
  }

  return (
    // A group, not a nested <form> (invalid inside the composer's form).
    <div
      role="group"
      aria-label={t("addModelLabel", { provider: providerName })}
      className="flex flex-col gap-1.5"
    >
      <div className="flex items-center gap-1.5">
        <Input
          autoFocus
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setFailure(null)
          }}
          onKeyDown={handleKeyDown}
          aria-label={t("addModelLabel", { provider: providerName })}
          aria-invalid={failure !== null}
          placeholder={t("addModelPlaceholder")}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          className="h-8 rounded-lg bg-elevated px-2.5 font-mono text-xs"
        />
        <Button
          type="button"
          size="sm"
          disabled={!id || isSaving}
          onClick={() => void add()}
          className="h-8 rounded-lg bg-brand text-on-brand hover:bg-brand/90"
        >
          {isSaving && <Loader2 aria-hidden className="animate-spin" />}
          {t("add")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone} className="h-8 rounded-lg">
          {tCommon("cancel")}
        </Button>
      </div>
      {failure && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-error">
          <CircleAlert aria-hidden className="size-3.5 shrink-0" />
          {t(`addErrors.${addErrorKey(failure)}`)}
        </p>
      )}
    </div>
  )
}
