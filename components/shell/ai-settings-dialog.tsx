"use client"

import { useState, type FormEvent } from "react"

import { CircleAlert, CircleCheck, ExternalLink, KeyRound, Loader2, Lock, X } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  EditorDialog,
  dialogDestructiveAction,
  dialogPrimaryAction,
} from "@/components/editor/editor-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { AiConnectionApi, AiConnectionDraft } from "@/hooks/use-ai-connection"
import { useLocalDateFormat } from "@/hooks/use-local-date-format"
import {
  AI_PROVIDER_INFO,
  AI_PROVIDERS,
  aiModelEfforts,
  aiModelName,
  connectionModelIds,
  fallbackEffort,
  recommendedModelOf,
  type AiConnectionView,
  type AiEffort,
  type AiProvider,
} from "@/lib/ai-providers"
import { cn } from "@/lib/utils"

interface AiSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  api: AiConnectionApi
  /** Called after a successful save (continues a request waiting on the connection). */
  onConnected: () => void
}

/** Error codes the dialog words (`aiSettings.errors.*`); others read as `unknown`. */
const KNOWN_ERRORS = [
  "invalid_input",
  "invalid_base_url",
  "not_https",
  "private_host",
  "key_required",
  "invalid_model",
  "too_many_models",
  "invalid_key",
  "no_credits",
  "rate_limited",
  "model_not_found",
  "no_tool_calls",
  "unreachable",
  "provider_error",
  "not_configured",
  "save_failed",
  "network",
  "remove_failed",
] as const

type KnownError = (typeof KNOWN_ERRORS)[number]

function errorKey(failure: string): KnownError | "unknown" {
  return (KNOWN_ERRORS as readonly string[]).includes(failure) ? (failure as KnownError) : "unknown"
}

const segmentClass =
  "flex h-8 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-elevated aria-pressed:text-copy-primary aria-pressed:shadow-card"

const fieldClass = "h-9 rounded-xl bg-elevated px-3"

/** One option of a radio list (models). */
const radioRowClass =
  "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1 text-sm text-copy-secondary transition-colors duration-(--duration-fast) hover:bg-elevated has-checked:bg-elevated has-checked:text-copy-primary has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/50"

/**
 * "AI settings" (spec 45): the user connects their own AI provider. Ghost AI
 * runs only with a connection, on the key of whoever starts the run. The key
 * is sent once, tested, encrypted on the server and never shown again (only
 * its last 4 characters).
 */
export function AiSettingsDialog({ open, onOpenChange, api, onConnected }: AiSettingsDialogProps) {
  const t = useTranslations("aiSettings")
  const connection = api.state.status === "ready" ? api.state.connection : null

  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      // Never taller than the screen: the form scrolls inside the panel.
      contentClassName="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto scrollbar-thin gap-4 p-5 sm:p-6"
    >
      {/* Mounted on each open: the form starts from the saved state. */}
      {open && (
        <AiSettingsForm
          // Restarts from the loaded connection if opened while loading.
          key={api.state.status}
          connection={connection}
          isLoading={api.state.status === "loading"}
          api={api}
          onConnected={onConnected}
          onCancel={() => onOpenChange(false)}
        />
      )}
    </EditorDialog>
  )
}

interface AiSettingsFormProps {
  connection: AiConnectionView | null
  isLoading: boolean
  api: AiConnectionApi
  onConnected: () => void
  onCancel: () => void
}

function AiSettingsForm({ connection, isLoading, api, onConnected, onCancel }: AiSettingsFormProps) {
  const t = useTranslations("aiSettings")
  const tCommon = useTranslations("common")
  const tMenu = useTranslations("aiModelMenu")
  const dates = useLocalDateFormat()
  const [provider, setProvider] = useState<AiProvider>(connection?.provider ?? "anthropic")
  const [modelId, setModelId] = useState(
    connection?.modelId ?? recommendedModelOf("anthropic")?.id ?? "",
  )
  const [effort, setEffort] = useState<AiEffort | null>(connection?.effort ?? null)
  const [baseUrl, setBaseUrl] = useState(connection?.baseUrl ?? "")
  const [apiKey, setApiKey] = useState("")
  const [isReplacingKey, setIsReplacingKey] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  /** What the last save did, for its confirmation line; null once anything changes. */
  const [justSaved, setJustSaved] = useState<"connection" | "defaults" | null>(null)
  const [removingModel, setRemovingModel] = useState<string | null>(null)

  const info = AI_PROVIDER_INFO[provider]
  const isCompatible = provider === "openai-compatible"
  const trimmedBaseUrl = baseUrl.trim().replace(/\/+$/, "")
  // The stored key can be kept only for the same provider and base URL.
  const canKeepKey =
    connection !== null &&
    connection.provider === provider &&
    (connection.baseUrl ?? "") === (isCompatible ? trimmedBaseUrl : "")
  const showsKeyField = !canKeepKey || isReplacingKey
  // Same connection, same key: only the defaults change, saved without a
  // test call (spec 45a).
  const isDefaultsOnly = canKeepKey && !isReplacingKey
  const efforts = aiModelEfforts(provider, modelId.trim())
  /** The effort shown and saved: null for a model without effort. */
  const shownEffort = fallbackEffort(efforts, effort)
  // OpenAI-compatible with the stored base URL: pick among the saved IDs.
  const savedModelIds =
    isCompatible && canKeepKey && connection ? connectionModelIds(connection) : null
  const isUnchanged =
    isDefaultsOnly &&
    connection.modelId === modelId.trim() &&
    fallbackEffort(efforts, connection.effort) === shownEffort
  const canSubmit =
    !isSaving &&
    !isRemoving &&
    removingModel === null &&
    modelId.trim() !== "" &&
    (!isCompatible || trimmedBaseUrl !== "") &&
    (showsKeyField ? apiKey.trim() !== "" : !isUnchanged)

  function chooseProvider(next: AiProvider) {
    setProvider(next)
    setFailure(null)
    setJustSaved(null)
    // A saved connection keeps its model; a new one starts on the
    // provider's recommended model (spec 45b).
    setModelId(
      connection?.provider === next ? connection.modelId : (recommendedModelOf(next)?.id ?? ""),
    )
    setEffort(connection?.provider === next ? connection.effort : null)
    if (next === "openai-compatible") setBaseUrl(connection?.baseUrl ?? "")
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    setIsSaving(true)
    setFailure(null)
    setJustSaved(null)
    const draft: AiConnectionDraft = {
      provider,
      modelId: modelId.trim(),
      effort: shownEffort,
      ...(isCompatible ? { baseUrl: trimmedBaseUrl } : {}),
      ...(showsKeyField ? { apiKey: apiKey.trim() } : {}),
    }
    const result = isDefaultsOnly
      ? await api.update({ modelId: draft.modelId, effort: draft.effort })
      : await api.save(draft)
    setIsSaving(false)
    if (result) {
      setFailure(result)
      return
    }
    // The key leaves the browser's memory as soon as it is saved.
    setApiKey("")
    setIsReplacingKey(false)
    setJustSaved(isDefaultsOnly ? "defaults" : "connection")
    onConnected()
  }

  async function handleRemoveModel(id: string) {
    setRemovingModel(id)
    setFailure(null)
    setJustSaved(null)
    const result = await api.update({ removeModel: id })
    setRemovingModel(null)
    if (result) {
      setFailure(result)
      return
    }
    // The removed ID was the one picked here: the first remaining one is.
    if (modelId.trim() === id && savedModelIds) {
      setModelId(savedModelIds.find((other) => other !== id) ?? "")
    }
  }

  async function handleRemove() {
    setIsRemoving(true)
    setFailure(null)
    const removed = await api.remove()
    setIsRemoving(false)
    setIsConfirmingRemove(false)
    if (!removed) setFailure("remove_failed")
  }

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-copy-muted">
        <Loader2 aria-hidden className="size-4 animate-spin" />
        {tCommon("loading")}
      </p>
    )
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">
      {connection && (
        <div className="flex flex-col gap-2 rounded-2xl border border-surface-border bg-subtle/60 p-3">
          <p className="flex items-center gap-2 text-sm font-medium text-copy-primary">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
            <span className="min-w-0 truncate">
              {t("connected", {
                model: aiModelName(connection.provider, connection.modelId),
                hint: connection.keyHint,
              })}
            </span>
          </p>
          <p className="text-xs text-copy-muted">
            {t("verified", { date: dates.messageTime(new Date(connection.verifiedAt)) })}
          </p>
          <div className="flex flex-wrap gap-2">
            {!isReplacingKey && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsReplacingKey(true)
                  setJustSaved(null)
                }}
              >
                <KeyRound />
                {t("replaceKey")}
              </Button>
            )}
            {isConfirmingRemove ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className={dialogDestructiveAction}
                  disabled={isRemoving}
                  onClick={() => void handleRemove()}
                >
                  {isRemoving && <Loader2 className="animate-spin" />}
                  {t("confirmRemove")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsConfirmingRemove(false)}
                >
                  {tCommon("cancel")}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-error"
                onClick={() => setIsConfirmingRemove(true)}
              >
                {t("remove")}
              </Button>
            )}
          </div>
          {isConfirmingRemove && (
            <p className="text-xs text-copy-muted">{t("removeWarning")}</p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <span id="ai-provider-label" className="kicker">
          {t("provider")}
        </span>
        <div
          role="group"
          aria-labelledby="ai-provider-label"
          className="grid grid-cols-2 gap-0.5 rounded-xl border border-surface-border bg-subtle/60 p-0.5 sm:grid-cols-4"
        >
          {AI_PROVIDERS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={provider === option}
              onClick={() => chooseProvider(option)}
              className={segmentClass}
            >
              {option === "openai-compatible" ? t("compatible") : AI_PROVIDER_INFO[option].name}
            </button>
          ))}
        </div>
        {isCompatible && <p className="text-xs text-copy-muted">{t("compatibleHint")}</p>}
      </div>

      {isCompatible ? (
        <>
          <label className="flex flex-col gap-2">
            <span className="kicker">{t("baseUrl")}</span>
            <Input
              type="url"
              inputMode="url"
              value={baseUrl}
              onChange={(event) => {
                setBaseUrl(event.target.value)
                setFailure(null)
              }}
              placeholder="https://api.example.com/v1"
              autoComplete="off"
              spellCheck={false}
              required
              className={fieldClass}
            />
          </label>
          {savedModelIds ? (
            <div className="flex flex-col gap-2">
              <span id="ai-model-label" className="kicker">
                {t("model")}
              </span>
              <div
                role="radiogroup"
                aria-labelledby="ai-model-label"
                className="flex flex-col gap-1 rounded-xl border border-surface-border bg-subtle/60 p-1"
              >
                {savedModelIds.map((id) => (
                  <div key={id} className="flex items-center gap-1">
                    <label className={cn(radioRowClass, "min-w-0 flex-1")}>
                      <input
                        type="radio"
                        name="ai-model"
                        value={id}
                        checked={modelId === id}
                        onChange={() => {
                          setModelId(id)
                          setFailure(null)
                          setJustSaved(null)
                        }}
                        className="sr-only"
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">{id}</span>
                    </label>
                    {savedModelIds.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={removingModel !== null || isSaving}
                        onClick={() => void handleRemoveModel(id)}
                        aria-label={t("removeModel", { model: id })}
                        title={t("removeModel", { model: id })}
                        className="shrink-0 rounded-lg text-copy-muted hover:text-error"
                      >
                        {removingModel === id ? <Loader2 className="animate-spin" /> : <X />}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-xs text-copy-muted">{t("defaultModelHint")}</p>
            </div>
          ) : (
            <label className="flex flex-col gap-2">
              <span className="kicker">{t("model")}</span>
              <Input
                value={modelId}
                onChange={(event) => {
                  setModelId(event.target.value)
                  setFailure(null)
                }}
                placeholder={t("modelIdPlaceholder")}
                autoComplete="off"
                spellCheck={false}
                required
                className={fieldClass}
              />
            </label>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <span id="ai-model-label" className="kicker">
            {t("model")}
          </span>
          <div
            role="radiogroup"
            aria-labelledby="ai-model-label"
            className="grid grid-cols-1 gap-0.5 rounded-xl border border-surface-border bg-subtle/60 p-1 sm:grid-cols-2"
          >
            {info.models.map((model) => (
              <label key={model.id} className={radioRowClass}>
                <input
                  type="radio"
                  name="ai-model"
                  value={model.id}
                  checked={modelId === model.id}
                  onChange={() => {
                    setModelId(model.id)
                    setFailure(null)
                    setJustSaved(null)
                  }}
                  className="sr-only"
                />
                {/* The API model ID as a tooltip: two columns leave no room for it. */}
                <span className="min-w-0 flex-1 truncate font-medium" title={model.id}>
                  {model.name}
                </span>
                {model.recommended && (
                  <span className="rounded-full bg-brand/12 px-1.5 py-0.5 text-[0.65rem] font-semibold text-brand-ink">
                    {t("recommended")}
                  </span>
                )}
                {model.tested && (
                  <span className="rounded-full bg-success-soft px-1.5 py-0.5 text-[0.65rem] font-semibold text-success">
                    {t("tested")}
                  </span>
                )}
              </label>
            ))}
          </div>
          <p className="text-xs text-copy-muted">{t("recommendedHint")}</p>
          {connection && <p className="text-xs text-copy-muted">{t("defaultModelHint")}</p>}
        </div>
      )}

      {shownEffort && (
        <div className="flex flex-col gap-2">
          <span id="ai-effort-label" className="kicker">
            {t("defaultEffort")}
          </span>
          <div
            role="group"
            aria-labelledby="ai-effort-label"
            className="grid grid-flow-col gap-0.5 rounded-xl border border-surface-border bg-subtle/60 p-0.5"
          >
            {efforts.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={shownEffort === level}
                onClick={() => {
                  setEffort(level)
                  setFailure(null)
                  setJustSaved(null)
                }}
                className={segmentClass}
              >
                {tMenu(`efforts.${level}`)}
              </button>
            ))}
          </div>
          {isCompatible && <p className="text-xs text-copy-muted">{tMenu("effortIfSupported")}</p>}
        </div>
      )}

      {showsKeyField ? (
        <label className="flex flex-col gap-2">
          <span className="kicker">{t("apiKey")}</span>
          <Input
            type="password"
            value={apiKey}
            onChange={(event) => {
              setApiKey(event.target.value)
              setFailure(null)
            }}
            placeholder={t("apiKeyPlaceholder")}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            data-1p-ignore
            data-lpignore="true"
            required
            className={fieldClass}
          />
        </label>
      ) : (
        <p className="flex items-center gap-2 text-sm text-copy-secondary">
          <KeyRound aria-hidden className="size-4 shrink-0 text-copy-muted" />
          {t("savedKey", { hint: connection?.keyHint ?? "" })}
        </p>
      )}

      <div className="flex flex-col gap-1.5 text-xs text-copy-muted">
        <p>
          {info.keyPageUrl ? (
            t.rich("getKey", {
              provider: info.name,
              link: (chunks) => (
                <a
                  href={info.keyPageUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-0.5 font-medium text-brand-ink underline-offset-2 hover:underline"
                >
                  {chunks}
                  <ExternalLink aria-hidden className="size-3" />
                </a>
              ),
            })
          ) : (
            t("getKeyCompatible")
          )}
        </p>
        <p className="flex items-start gap-1.5">
          <Lock aria-hidden className="mt-0.5 size-3 shrink-0" />
          {t("privacy")}
        </p>
      </div>

      {failure && (
        <p
          role="alert"
          className={cn("flex items-start gap-2 rounded-xl bg-error-soft px-3 py-2 text-sm text-error")}
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t(`errors.${errorKey(failure)}`)}
        </p>
      )}
      {justSaved && !failure && (
        <p role="status" className="flex items-center gap-2 text-sm text-success">
          <CircleCheck aria-hidden className="size-4 shrink-0" />
          {justSaved === "defaults" ? t("savedDefaults") : t("saved")}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel}>
          {tCommon("close")}
        </Button>
        <Button type="submit" className={dialogPrimaryAction} disabled={!canSubmit}>
          {isSaving && <Loader2 className="animate-spin" />}
          {isDefaultsOnly
            ? isSaving
              ? t("saving")
              : t("save")
            : isSaving
              ? t("testing")
              : t("testAndSave")}
        </Button>
      </div>
    </form>
  )
}
