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
import { Bot, CircleAlert, LoaderCircle, SendHorizontal } from "lucide-react"

import { useAiActivity } from "@/components/editor/ai-activity"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import {
  AiChatSendError,
  useAiChatFeed,
  useHasAiChatFeed,
} from "@/hooks/use-ai-chat"
import type { DesignRun } from "@/hooks/use-design-run"
import { getInitials } from "@/lib/initials"
import { cn } from "@/lib/utils"
import {
  isFinishedStatus,
  MAX_CHAT_MESSAGE_LENGTH,
  statusText,
  type AiChatMessage,
  type AiStatusMessage,
} from "@/types/tasks"

const STARTER_PROMPTS = [
  "Design an e-commerce backend",
  "Create a chat app architecture",
  "Build a CI/CD pipeline",
]

/** Matches the textarea's `max-h-40`; past this it scrolls instead of growing. */
const INPUT_MAX_HEIGHT = 160

/**
 * Chat accent: the green of the canvas palette (`NODE_COLORS` green text,
 * `#62C073` in ui-context.md), on dark `page` text for contrast.
 */
const accentFill = "bg-[#62C073] text-page"

/**
 * AI Architect tab: the room's shared chat (Liveblocks feed `ai-chat`), an
 * empty state with starter prompts, and the prompt input. Submitting posts the
 * prompt to the chat and starts a design run (`designRun`, owned by the
 * sidebar); the AI's final reply and any error arrive as chat messages, and
 * the canvas updates live through Liveblocks. While a run is active (this
 * client's, or anyone's in the room) the input is disabled and a status strip
 * above it shows the newest message of `ai-status-feed`.
 */
export function AiArchitectPanel({ designRun }: { designRun: DesignRun }) {
  const { latest, isGenerating } = useAiActivity()
  const hasFeed = useHasAiChatFeed()
  const { isRunActive, canStart, start } = designRun
  const currentUserId = useSelf((me) => me.id) ?? null
  const isBusy = isRunActive || isGenerating
  const [draft, setDraft] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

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
      setSendError(
        error instanceof AiChatSendError
          ? error.message
          : "Message not sent. Try again.",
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

  const emptyState = <ChatEmptyState onPickPrompt={applyStarterPrompt} />
  const sendDisabled = isBusy || isSending || !canStart || !draft.trim()

  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        {/* The feed is created by the first message; until then the room has no chat. */}
        {hasFeed ? (
          <ChatTranscript currentUserId={currentUserId} emptyState={emptyState} />
        ) : (
          emptyState
        )}
      </ScrollArea>

      <form
        onSubmit={handleSubmit}
        aria-busy={isBusy || isSending}
        className="border-t border-surface-border p-3"
      >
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
            placeholder={
              isBusy
                ? "Ghost AI is working…"
                : "Describe the system you want to build…"
            }
            aria-label="Message the room"
            className="max-h-40 min-h-18 resize-none overflow-y-auto rounded-xl bg-elevated pr-14 text-copy-primary [scrollbar-color:var(--border-subtle)_transparent] [scrollbar-width:thin] placeholder:text-copy-faint dark:bg-elevated"
          />
          <Button
            type="submit"
            size="icon"
            disabled={sendDisabled}
            aria-label={
              isBusy
                ? "Ghost AI is working"
                : isSending
                  ? "Sending message"
                  : "Send message"
            }
            className={cn(
              "absolute right-3.5 bottom-2 hover:bg-[#62C073]/85 disabled:opacity-40",
              accentFill,
            )}
          >
            {isBusy || isSending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <SendHorizontal />
            )}
          </Button>
        </div>
        <p className="mt-1.5 text-[0.7rem] text-copy-faint">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </>
  )
}

function ChatEmptyState({
  onPickPrompt,
}: {
  onPickPrompt: (prompt: string) => void
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-ai/15 text-ai-text">
        <Bot className="size-6" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-copy-primary">
          Design with the AI Architect
        </p>
        <p className="text-xs text-copy-muted">
          Describe a system and Ghost AI will sketch its architecture on the
          canvas.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onPickPrompt(prompt)}
            className="rounded-full bg-subtle px-3 py-1.5 text-xs text-ai-text transition-colors outline-none hover:bg-ai/15 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {prompt}
          </button>
        ))}
      </div>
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
}: {
  currentUserId: string | null
  emptyState: ReactNode
}) {
  const { entries, isLoading, error, hasFetchedAll, isFetchingMore, fetchMore } =
    useAiChatFeed()
  const endRef = useRef<HTMLDivElement>(null)
  const lastId = entries.at(-1)?.id

  // Follow new messages; loading older ones (which changes only the start of
  // the list) keeps the scroll position.
  useEffect(() => {
    if (lastId) endRef.current?.scrollIntoView({ block: "end" })
  }, [lastId])

  if (isLoading) {
    return (
      <p className="flex items-center justify-center gap-2 px-6 py-10 text-xs text-copy-muted">
        <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
        Loading messages…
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
        Could not load the chat.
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
          Load earlier messages
        </Button>
      )}
      <ol className="flex flex-col gap-3" aria-label="Conversation">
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

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
})
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
})
const fullFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "full",
  timeStyle: "short",
})

/** Time only for today's messages, date and time for older ones. */
function formatMessageTime(date: Date): string {
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return (sameDay ? timeFormat : dateTimeFormat).format(date)
}

/** One message: sender, time and content. Own messages sit on the right. */
function ChatMessageItem({
  message,
  isOwn,
}: {
  message: AiChatMessage
  isOwn: boolean
}) {
  const date = new Date(message.timestamp)
  const isAssistant = message.role === "assistant"

  return (
    <li
      className={cn(
        "flex max-w-[90%] gap-2",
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
            {isOwn ? "You" : message.sender.name}
          </span>
          <time
            dateTime={date.toISOString()}
            title={fullFormat.format(date)}
            className="shrink-0 text-copy-faint"
          >
            {formatMessageTime(date)}
          </time>
        </p>
        <p
          className={cn(
            "rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
            isAssistant
              ? "border border-surface-border bg-elevated text-copy-primary"
              : accentFill,
          )}
        >
          {message.content}
        </p>
      </div>
    </li>
  )
}

function SenderAvatar({ message }: { message: AiChatMessage }) {
  if (message.role === "assistant") {
    return (
      <span
        aria-hidden
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-ai/15 text-ai-text"
      >
        <Bot className="size-3.5" />
      </span>
    )
  }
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
 * Compact strip above the input, shown only while a run is active: the newest
 * `ai-status-feed` message when it describes the current run, otherwise a
 * generic working line (a finished status is from an earlier run).
 */
function AiStatusStrip({
  status,
  isActive,
}: {
  status: AiStatusMessage | null
  isActive: boolean
}) {
  const shown: AiStatusMessage | null = !isActive
    ? null
    : status && !isFinishedStatus(status)
      ? status
      : { kind: "processing" }

  return (
    <div role="status" aria-live="polite">
      {shown && (
        <p className="mb-2 flex items-center gap-2 rounded-lg border border-[#62C073]/30 bg-elevated px-2.5 py-1.5 text-xs text-copy-primary">
          <span aria-hidden className="relative flex size-2 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#62C073] opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-[#62C073]" />
          </span>
          <span className="line-clamp-2">{statusText(shown)}</span>
        </p>
      )}
    </div>
  )
}
