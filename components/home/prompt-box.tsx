"use client"

import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"

import { ArrowUp, CircleAlert, LoaderCircle, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { usePromptProject } from "@/hooks/use-prompt-project"
import { cn } from "@/lib/utils"
import { MAX_CHAT_MESSAGE_LENGTH } from "@/types/tasks"

/** Matches the textarea's `max-h-48`; past this it scrolls. */
const INPUT_MAX_HEIGHT = 192

/**
 * "Describe a system": Enter creates a project named after the first words
 * and opens it with the description sent to the AI (`usePromptProject`).
 */
export function PromptBox() {
  const t = useTranslations("home.prompt")
  const { isCreating, error, clearError, create } = usePromptProject()
  const [draft, setDraft] = useState("")
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const canSubmit = draft.trim() !== "" && !isCreating

  // Grow with the content, up to the max height.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = "auto"
    input.style.height = `${Math.min(input.scrollHeight, INPUT_MAX_HEIGHT)}px`
  }, [draft])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canSubmit) void create(draft)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter submits; Shift+Enter (and IME composition) adds a line.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return
    }
    event.preventDefault()
    if (canSubmit) void create(draft)
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={isCreating} className="w-full">
      <div
        className={cn(
          "glass-strong flex flex-col gap-2 rounded-3xl p-3 transition-shadow duration-(--duration-base) focus-within:ring-3 focus-within:ring-ring/30",
          error && "ring-2 ring-error/40",
        )}
      >
        <label
          htmlFor="home-prompt"
          className="flex items-center gap-1.5 px-2 pt-1 text-xs font-medium text-brand-ink"
        >
          <Sparkles aria-hidden className="size-3.5" />
          {t("label")}
        </label>
        <textarea
          ref={inputRef}
          id="home-prompt"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            if (error) clearError()
          }}
          onKeyDown={handleKeyDown}
          disabled={isCreating}
          rows={2}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          placeholder={t("placeholder")}
          aria-describedby="home-prompt-hint"
          className="scrollbar-thin max-h-48 min-h-14 w-full resize-none bg-transparent px-2 text-base text-copy-primary outline-none placeholder:text-copy-faint disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 pl-2">
          <p
            id="home-prompt-hint"
            className="text-xs text-copy-muted max-sm:sr-only"
            aria-live="polite"
          >
            {isCreating ? t("creating") : t("hint")}
          </p>
          <Button
            type="submit"
            disabled={!canSubmit}
            aria-label={isCreating ? t("creating") : t("submit")}
            className="ml-auto h-9 rounded-xl bg-brand px-3 text-on-brand hover:bg-brand/90"
          >
            {isCreating ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <ArrowUp aria-hidden />
            )}
            <span className="max-sm:sr-only">{t("submit")}</span>
          </Button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-2 flex items-center justify-center gap-2 text-sm text-error"
        >
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </form>
  )
}
