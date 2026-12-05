"use client"

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import {
  useFeedMessages,
  useFeeds,
  useOthers,
  useSelf,
} from "@liveblocks/react"

import { AI_STATUS_FEED_ID } from "@/lib/ai-agent"
import {
  isFinishedStatus,
  parseAiStatusMessage,
  type AiStatusMessage,
} from "@/types/tasks"

/**
 * Page size when loading the feed. Tasks trim the feed below this, so the
 * first page holds every message.
 */
const FEED_PAGE_SIZE = 50

/**
 * How long an unfinished status counts as active without a newer message
 * (the design task's `maxDuration`). Covers a run that died without writing
 * `complete` or `error`, so the room is never stuck in "generating".
 */
const ACTIVE_STATUS_TTL_MS = 5 * 60 * 1000

/** The newest valid message of the AI status feed. */
export type LatestAiStatus = {
  id: string
  /** Milliseconds since epoch, as Liveblocks reports it. */
  createdAt: number
  status: AiStatusMessage
}

export type AiActivity = {
  /** Newest valid status message, or null when there is none (yet). */
  latest: LatestAiStatus | null
  /**
   * True while an AI generation is running for this room: someone's presence
   * says `thinking`, or the newest status is unfinished and recent.
   */
  isGenerating: boolean
}

const AiActivityContext = createContext<AiActivity>({
  latest: null,
  isGenerating: false,
})

/** Shared AI activity of the current room. */
export function useAiActivity(): AiActivity {
  return useContext(AiActivityContext)
}

/**
 * Reads the room's shared AI activity once and hands it to everything below
 * (AI sidebar, canvas status pill). Must render inside a `RoomProvider`. Uses
 * the non-suspense hooks, so it neither blocks rendering while the room
 * connects nor fails when it cannot: the activity is then simply empty.
 */
export function AiActivityProvider({ children }: { children: ReactNode }) {
  const { feeds } = useFeeds()
  // Subscribe only once the feed exists; the first AI run creates it.
  const hasFeed = feeds?.some((feed) => feed.feedId === AI_STATUS_FEED_ID)
  const [latest, setLatest] = useState<LatestAiStatus | null>(null)

  const someoneThinking = useOthers((others) =>
    others.some((other) => other.presence.thinking === true),
  )
  const selfThinking = useSelf((me) => me.presence.thinking === true) === true

  const feedActive = useFeedStatusActive(hasFeed ? latest : null)
  const isGenerating = someoneThinking || selfThinking || feedActive

  const value = useMemo<AiActivity>(
    () => ({ latest: hasFeed ? latest : null, isGenerating }),
    [hasFeed, latest, isGenerating],
  )

  return (
    <AiActivityContext value={value}>
      {hasFeed && <LatestStatusReader onChange={setLatest} />}
      {children}
    </AiActivityContext>
  )
}

/** Whether the latest status is unfinished and recent; updates when it expires. */
function useFeedStatusActive(latest: LatestAiStatus | null): boolean {
  const [expiredId, setExpiredId] = useState<string | null>(null)
  const unfinished = latest !== null && !isFinishedStatus(latest.status)

  useEffect(() => {
    if (!latest || isFinishedStatus(latest.status)) return
    const remaining = latest.createdAt + ACTIVE_STATUS_TTL_MS - Date.now()
    const timer = setTimeout(
      () => setExpiredId(latest.id),
      Math.max(0, remaining),
    )
    return () => clearTimeout(timer)
  }, [latest])

  return unfinished && latest.id !== expiredId
}

/**
 * Subscribes to the status feed and reports its newest valid message. Feed
 * data comes from the network, so each message goes through
 * `parseAiStatusMessage`; invalid ones are skipped.
 */
function LatestStatusReader({
  onChange,
}: {
  onChange: (latest: LatestAiStatus | null) => void
}) {
  const { messages } = useFeedMessages(AI_STATUS_FEED_ID, {
    limit: FEED_PAGE_SIZE,
  })

  const latest = useMemo(() => {
    let newest: LatestAiStatus | null = null
    for (const message of messages ?? []) {
      if (newest && message.createdAt < newest.createdAt) continue
      const status = parseAiStatusMessage(message.data)
      if (!status) continue
      newest = { id: message.id, createdAt: message.createdAt, status }
    }
    return newest
  }, [messages])

  useEffect(() => {
    onChange(latest)
  }, [latest, onChange])

  // Forget the status when the feed goes away (e.g. deleted).
  useEffect(() => () => onChange(null), [onChange])

  return null
}
