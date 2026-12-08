"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { useSelf } from "@liveblocks/react"
import { CircleAlert, Ghost, LoaderCircle, SendHorizontal } from "lucide-react"
import { useTranslations } from "next-intl"

import { useAiActivity } from "@/components/editor/ai-activity"
import { ConnectAiCard } from "@/components/editor/connect-ai-card"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import {
  AiChatSendError,
  useAiChatFeed,
  useHasAiChatFeed,
} from "@/hooks/use-ai-chat"
import { useAiStatusText } from "@/hooks/use-ai-status-text"
import type { DesignRun } from "@/hooks/use-design-run"
import { useLocalDateFormat } from "@/hooks/use-local-date-format"
import { getInitials } from "@/lib/initials"
import { cn } from "@/lib/utils"
import {
  isFinishedStatus,
  MAX_CHAT_MESSAGE_LENGTH,
  type AiChatMessage,
  type AiStatusMessage,
} from "@/types/tasks"

/** Starter chips: real requests, in the user's language (`ai.chat.starters`). */
const STARTER_PROMPTS = ["urlShortener", "chatApp", "ecommerce"] as const

/** Matches the textarea's `max-h-40`; past this it scrolls instead of growing. */
const INPUT_MAX_HEIGHT = 160

/** User chat bubbles: ink (the 30% role in ui-context.md). */
const userBubble = "bg-primary text-primary-foreground"

/** AI messages: on glass, beside the Ghost AI mark. */
const aiBubble =
  "border border-glass-border bg-glass-strong text-copy-primary shadow-card"

/** Send button: the accent, reserved for the main action. */
const sendButton = "bg-brand text-on-brand hover:bg-brand/90"

/** The Ghost AI mark at message size: violet tile with the ghost. */
function AiMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand text-on-brand shadow-card",
        className,
      )}
    >
      <Ghost className="size-3.5" />
    </span>
  )
}

/**
 * AI Architect tab: the room's shared chat (Liveblocks feed `ai-chat`), an
 * empty state, suggestion chips above the composer while the chat is empty,
 * and the prompt input. Submitting posts the
 * prompt to the chat and starts a design run (`designRun`, owned by the
 * sidebar); the AI's final reply and any error arrive as chat messages, and
 * the canvas updates live through Liveblocks. While a run is active (this
 * client's, or anyone's in the room) the input is disabled and a status strip
 * above it shows the newest message of `ai-status-feed`.
 */
export function AiArchitectPanel({
  designRun,
  draftSeed = null,
}: {
  designRun: DesignRun
  /** Text to put in the input when it changes (a prompt that was not sent). */
  draftSeed?: string | null
}) {
  const t = useTranslations("ai.chat")
  const { latest, isGenerating } = useAiActivity()
  const hasFeed = useHasAiChatFeed()
  const { isRunActive, canStart, start } = designRun
  const currentUserId = useSelf((me) => me.id) ?? null
  const isBusy = isRunActive || isGenerating
  // Without an AI connection the composer gives way to "Connect your AI" (spec 45).
  const { isDisconnected } = useAiConnection()
  const [draft, setDraft] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // Messages in the transcript; suggestion chips show while it is empty.
  const [messageCount, setMessageCount] = useState(0)
  const [seenSeed, setSeenSeed] = useState(draftSeed)
  if (draftSeed !== seenSeed) {
    setSeenSeed(draftSeed)
    if (draftSeed) setDraft(draftSeed)
  }

  // Grow the textarea with its content, between its min and max height.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = "auto"
    input.style.height = `${Math.min(input.scrollHeight, INPUT_MAX_HEIGHT)}px`
  }, [draft])

  async function submit() {
    const content = draft.trim()
    if (!content || isBusy || isSending || !canStart) return
    setIsSending(true)
    setSendError(null)
    try {
      // Resolves once the prompt is in the chat and the run was requested;
      // failures to start the run are posted to the chat by the AI.
      await start(content)
      setDraft((current) => (current.trim() === content ? "" : current))
    } catch (error) {
      const reason = error instanceof AiChatSendError ? error.reason : "notSent"
      setSendError(
        reason === "tooLong"
          ? t("errors.tooLong", { max: MAX_CHAT_MESSAGE_LENGTH })
          : t(`errors.${reason}`),
      )
    } finally {
      setIsSending(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter (and IME composition) inserts a newline.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return
    }
    event.preventDefault()
    void submit()
  }

  function applyStarterPrompt(prompt: string) {
    setDraft(prompt)
    setSendError(null)
    inputRef.current?.focus()
  }

  const emptyState = <ChatEmptyState />
  const isChatEmpty = !hasFeed || messageCount === 0
  const sendDisabled = isBusy || isSending || !canStart || !draft.trim()

  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        {/* The feed is created by the first message; until then the room has no chat. */}
        {hasFeed ? (
          <ChatTranscript
            currentUserId={currentUserId}
            emptyState={emptyState}
            onCountChange={setMessageCount}
          />
        ) : (
          emptyState
        )}
      </ScrollArea>

      {isDisconnected ? (
        <ConnectAiCard />
      ) : (
        <form
          onSubmit={handleSubmit}
          aria-busy={isBusy || isSending}
          className="p-3"
        >
          {isChatEmpty && !isBusy && (
            <SuggestionChips onPickPrompt={applyStarterPrompt} />
          )}
          <AiStatusStrip
            status={latest?.status ?? null}
            isActive={isBusy}
          />
          {sendError && (
            <p
              role="alert"
              className="mb-2 flex items-center gap-2 rounded-lg bg-elevated px-2.5 py-1.5 text-xs text-error"
            >
              <CircleAlert aria-hidden className="size-3.5 shrink-0" />
              <span className="line-clamp-2">{sendError}</span>
            </p>
          )}
          <div className="relative">
            <Textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setSendError(null)
              }}
              onKeyDown={handleKeyDown}
              disabled={isBusy}
              rows={1}
              maxLength={MAX_CHAT_MESSAGE_LENGTH}
              placeholder={isBusy ? t("placeholderBusy") : t("placeholder")}
              aria-label={t("inputLabel")}
              className="max-h-40 min-h-18 resize-none overflow-y-auto rounded-xl bg-elevated pr-14 text-copy-primary [scrollbar-color:var(--border-subtle)_transparent] [scrollbar-width:thin] placeholder:text-copy-faint dark:bg-elevated"
            />
            <Button
              type="submit"
              size="icon"
              disabled={sendDisabled}
              aria-label={
                isBusy ? t("busy") : isSending ? t("sending") : t("send")
              }
              className={cn(
                "absolute right-3.5 bottom-2 disabled:opacity-40",
                sendButton,
              )}
            >
              {isBusy || isSending ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <SendHorizontal />
              )}
            </Button>
          </div>
          <div className="mt-1.5 flex items-start justify-between gap-2">
            {/* Model and effort of the next run (spec 45a); the composer keeps focus after a pick. */}
            <AiModelMenu returnFocusRef={inputRef} side="top" className="-ml-2 flex-1" />
            <p className="shrink-0 pt-1.5 text-right text-[0.7rem] text-copy-faint max-[22rem]:hidden">
              {t("hint")}
            </p>
          </div>
        </form>
      )}
    </>
  )
}

function ChatEmptyState() {
  const t = useTranslations("ai.chat")
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
      <AiMark className="size-12 rounded-2xl [&_svg]:size-6" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-copy-primary">
          {t("emptyTitle")}
        </p>
        <p className="text-xs text-copy-muted">{t("emptyDescription")}</p>
      </div>
    </div>
  )
}

/** Starter requests above the composer while the chat is empty. */
function SuggestionChips({
  onPickPrompt,
}: {
  onPickPrompt: (prompt: string) => void
}) {
  const t = useTranslations("ai.chat")
  return (
    <div
      role="group"
      aria-label={t("suggestions")}
      className="mb-2 flex flex-wrap gap-1.5"
    >
      {STARTER_PROMPTS.map((key) => {
        const prompt = t(`starters.${key}`)
        return (
          <button
            key={key}
            type="button"
            onClick={() => onPickPrompt(prompt)}
            className="rounded-full border border-surface-border bg-elevated px-3 py-1.5 text-left text-xs text-copy-secondary transition-colors duration-(--duration-fast) outline-none hover:border-brand/40 hover:bg-accent-dim hover:text-brand-ink focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {prompt}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The room's chat, oldest first. Mounted only once the chat feed exists, since
 * it subscribes to it; messages that fail validation are not shown.
 */
function ChatTranscript({
  currentUserId,
  emptyState,
  onCountChange,
}: {
  currentUserId: string | null
  emptyState: ReactNode
  /** Reports how many messages are shown. */
  onCountChange: (count: number) => void
}) {
  const t = useTranslations("ai.chat")
  const { entries, isLoading, error, hasFetchedAll, isFetchingMore, fetchMore } =
    useAiChatFeed()
  const endRef = useRef<HTMLDivElement>(null)
  const lastId = entries.at(-1)?.id

  useEffect(() => {
    onCountChange(entries.length)
  }, [entries.length, onCountChange])
  useEffect(() => () => onCountChange(0), [onCountChange])

  // Follow new messages; loading older ones (which changes only the start of
  // the list) keeps the scroll position. Scrolls the chat's own viewport
  // only: `scrollIntoView` would also scroll the workspace sideways to reach
  // the sidebar while it is closed (translated off-screen).
  useEffect(() => {
    if (!lastId) return
    const viewport = endRef.current?.closest<HTMLElement>(
      "[data-slot='scroll-area-viewport']",
    )
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  }, [lastId])

  if (isLoading) {
    return (
      <p className="flex items-center justify-center gap-2 px-6 py-10 text-xs text-copy-muted">
        <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
        {t("loading")}
      </p>
    )
  }
  if (error && entries.length === 0) {
    return (
      <p
        role="alert"
        className="flex items-center justify-center gap-2 px-6 py-10 text-xs text-error"
      >
        <CircleAlert aria-hidden className="size-3.5" />
        {t("loadFailed")}
      </p>
    )
  }
  if (entries.length === 0) return emptyState

  return (
    <div className="flex flex-col gap-3 p-3">
      {!hasFetchedAll && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={fetchMore}
          disabled={isFetchingMore}
          className="self-center text-xs text-copy-muted"
        >
          {isFetchingMore && <LoaderCircle aria-hidden className="animate-spin" />}
          {t("loadEarlier")}
        </Button>
      )}
      <ol className="flex flex-col gap-3" aria-label={t("conversation")}>
        {entries.map(({ id, message }) => (
          <ChatMessageItem
            key={id}
            message={message}
            isOwn={message.role === "user" && message.sender.id === currentUserId}
          />
        ))}
      </ol>
      <div ref={endRef} />
    </div>
  )
}

/** One message: sender, time and content. Own messages sit on the right. */
function ChatMessageItem({
  message,
  isOwn,
}: {
  message: AiChatMessage
  isOwn: boolean
}) {
  const t = useTranslations("ai.chat")
  const dateFormat = useLocalDateFormat()
  const date = new Date(message.timestamp)
  const isAssistant = message.role === "assistant"

  return (
    <li
      className={cn(
        "message-enter flex max-w-[90%] gap-2",
        isOwn ? "self-end" : "self-start",
      )}
    >
      {!isOwn && <SenderAvatar message={message} />}
      <div className={cn("flex min-w-0 flex-col gap-1", isOwn && "items-end")}>
        <p className="flex max-w-full items-baseline gap-1.5 text-[0.7rem]">
          <span
            className={cn(
              "truncate font-medium",
              isAssistant ? "text-ai-text" : "text-copy-secondary",
            )}
          >
            {isOwn ? t("you") : message.sender.name}
          </span>
          <time
            dateTime={date.toISOString()}
            title={dateFormat.fullDateTime(date)}
            className="shrink-0 text-copy-faint"
          >
            {dateFormat.messageTime(date)}
          </time>
        </p>
        <p
          className={cn(
            "rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
            isAssistant ? aiBubble : userBubble,
          )}
        >
          {message.content}
        </p>
      </div>
    </li>
  )
}

function SenderAvatar({ message }: { message: AiChatMessage }) {
  if (message.role === "assistant") return <AiMark className="mt-0.5" />
  const { name, avatar, color } = message.sender
  return (
    <Avatar size="sm" className="mt-0.5" aria-hidden>
      {avatar && <AvatarImage src={avatar} alt="" />}
      <AvatarFallback
        className="text-[0.6rem] font-semibold text-page"
        style={{ backgroundColor: color ?? "var(--accent-ai)" }}
      >
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  )
}

/**
 * Working strip above the input, shown only while a run is active: a slim
 * animated gradient line and the current step (the newest `ai-status-feed`
 * message when it describes the current run, otherwise a generic working
 * line; a finished status is from an earlier run).
 */
function AiStatusStrip({
  status,
  isActive,
}: {
  status: AiStatusMessage | null
  isActive: boolean
}) {
  const statusText = useAiStatusText()
  const shown: AiStatusMessage | null = !isActive
    ? null
    : status && !isFinishedStatus(status)
      ? status
      : { kind: "processing" }

  return (
    <div role="status" aria-live="polite">
      {shown && (
        <div className="mb-2.5 flex flex-col gap-1.5">
          <span aria-hidden className="ai-progress h-0.5 rounded-full" />
          <p className="line-clamp-2 text-xs text-ai-text">{statusText(shown)}</p>
        </div>
      )}
    </div>
  )
}
