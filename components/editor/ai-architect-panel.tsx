"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"

import { Bot, SendHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

interface ChatMessage {
  id: number
  role: "user" | "assistant"
  content: string
}

const STARTER_PROMPTS = [
  "Design an e-commerce backend",
  "Create a chat app architecture",
  "Build a CI/CD pipeline",
]

/** Matches the textarea's `max-h-40`; past this it scrolls instead of growing. */
const INPUT_MAX_HEIGHT = 160

/**
 * AI Architect tab: chat transcript, empty state with starter prompts, and the
 * message input. UI only: messages stay local and nothing is sent to an AI yet.
 */
export function AiArchitectPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState("")
  const nextId = useRef(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  // Grow the textarea with its content, between its min and max height.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = "auto"
    input.style.height = `${Math.min(input.scrollHeight, INPUT_MAX_HEIGHT)}px`
  }, [draft])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages])

  function send() {
    const content = draft.trim()
    if (!content) return
    setMessages((current) => [
      ...current,
      { id: nextId.current++, role: "user", content },
    ])
    setDraft("")
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    send()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter (and IME composition) inserts a newline.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return
    }
    event.preventDefault()
    send()
  }

  function applyStarterPrompt(prompt: string) {
    setDraft(prompt)
    inputRef.current?.focus()
  }

  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-ai/15 text-ai-text">
              <Bot className="size-6" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium text-copy-primary">
                Design with the AI Architect
              </p>
              <p className="text-xs text-copy-muted">
                Describe a system and Ghost AI will sketch its architecture on
                the canvas.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => applyStarterPrompt(prompt)}
                  className="rounded-full bg-subtle px-3 py-1.5 text-xs text-ai-text transition-colors outline-none hover:bg-ai/15 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="flex flex-col gap-3 p-3" aria-label="Conversation">
            {messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "max-w-[85%] rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
                  message.role === "user"
                    ? "self-end border-2 border-brand/50 bg-accent-dim text-copy-primary"
                    : "self-start border border-surface-border bg-elevated text-ai-text"
                )}
              >
                {message.content}
              </li>
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </ScrollArea>

      <form
        onSubmit={handleSubmit}
        className="border-t border-surface-border p-3"
      >
        <div className="relative">
          <Textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Describe the system you want to build…"
            aria-label="Message the AI Architect"
            className="max-h-40 min-h-18 resize-none overflow-y-auto rounded-xl bg-elevated pr-12 text-copy-primary placeholder:text-copy-faint dark:bg-elevated"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="absolute right-2 bottom-2 bg-ai text-white hover:bg-ai/80"
          >
            <SendHorizontal />
          </Button>
        </div>
        <p className="mt-1.5 text-[0.7rem] text-copy-faint">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </>
  )
}
