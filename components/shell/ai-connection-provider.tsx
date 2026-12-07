"use client"

import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react"

import { AiSettingsDialog } from "@/components/shell/ai-settings-dialog"
import {
  useAiConnectionApi,
  type AiConnectionApi,
  type AiConnectionSaveFailure,
  type AiConnectionState,
} from "@/hooks/use-ai-connection"
import {
  aiModelEfforts,
  connectionAllowsModel,
  fallbackEffort,
  type AiConnectionView,
  type AiRunChoice,
} from "@/lib/ai-providers"

/** The user's AI connection and the "AI settings" dialog (spec 45). */
export interface AiConnectionContextValue {
  state: AiConnectionState
  /** True once loaded with a connection. */
  isConnected: boolean
  /** True once loaded without one: the AI is not usable. */
  isDisconnected: boolean
  openSettings: () => void
  /**
   * Runs `then` now when connected; otherwise opens the dialog and runs it
   * once the user has connected (dropped if they close the dialog first).
   */
  requireConnection: (then: () => void) => void
  markDisconnected: AiConnectionApi["markDisconnected"]
  /**
   * The model and effort the next run uses (spec 45a): the user's pick in
   * the model menu, else the connection's defaults; null without a
   * connection. Per browser tab, never shared with collaborators.
   */
  choice: AiRunChoice | null
  setChoice: (choice: AiRunChoice) => void
  /**
   * Saves one more OpenAI-compatible model ID and picks it; resolves with a
   * failure code, or null once saved.
   */
  addModel: (modelId: string) => Promise<AiConnectionSaveFailure | null>
  /** A run started with `choice`: it is now the connection's defaults. */
  applyRunDefaults: AiConnectionApi["applyRunDefaults"]
}

/** The connection's defaults as a choice (Medium where the model has effort and none is set). */
function defaultChoice(connection: AiConnectionView): AiRunChoice {
  return {
    modelId: connection.modelId,
    effort: fallbackEffort(aiModelEfforts(connection.provider, connection.modelId), connection.effort),
  }
}

/** The pick when the connection still allows it, else the connection's defaults. */
function currentChoice(connection: AiConnectionView, picked: AiRunChoice | null): AiRunChoice {
  if (!picked || !connectionAllowsModel(connection, picked.modelId)) return defaultChoice(connection)
  const efforts = aiModelEfforts(connection.provider, picked.modelId)
  if (picked.effort !== null && efforts.includes(picked.effort)) return picked
  // No effort picked yet, or one this model does not accept.
  return { ...picked, effort: fallbackEffort(efforts, connection.effort) }
}

const AiConnectionContext = createContext<AiConnectionContextValue | null>(null)

/** The AI connection context; throws outside `AiConnectionProvider`. */
export function useAiConnection(): AiConnectionContextValue {
  const value = use(AiConnectionContext)
  if (!value) throw new Error("useAiConnection must be used inside AiConnectionProvider")
  return value
}

/** The context when there is one (the user menu also renders outside the app's shells). */
export function useOptionalAiConnection(): AiConnectionContextValue | null {
  return use(AiConnectionContext)
}

/**
 * Loads the signed-in user's AI connection once and hosts the settings
 * dialog. Wraps the projects home and the workspace.
 */
export function AiConnectionProvider({ children }: { children: ReactNode }) {
  const api = useAiConnectionApi()
  const [isOpen, setIsOpen] = useState(false)
  /** What to do once connected (from `requireConnection`). */
  const afterConnect = useRef<(() => void) | null>(null)
  const [picked, setPicked] = useState<AiRunChoice | null>(null)
  const connection = api.state.status === "ready" ? api.state.connection : null
  const choice = useMemo(
    () => (connection ? currentChoice(connection, picked) : null),
    [connection, picked],
  )
  const { update } = api

  const addModel = useCallback(
    async (modelId: string) => {
      const failure = await update({ addModel: modelId })
      if (!failure) setPicked({ modelId, effort: null })
      return failure
    },
    [update],
  )

  const isConnected = api.state.status === "ready" && api.state.connection !== null
  const isDisconnected = api.state.status === "ready" && api.state.connection === null

  const openSettings = useCallback(() => {
    afterConnect.current = null
    setIsOpen(true)
  }, [])

  const requireConnection = useCallback(
    (then: () => void) => {
      if (isConnected) {
        then()
        return
      }
      afterConnect.current = then
      setIsOpen(true)
    },
    [isConnected],
  )

  function handleOpenChange(open: boolean) {
    setIsOpen(open)
    if (!open) afterConnect.current = null
  }

  function handleConnected() {
    const then = afterConnect.current
    afterConnect.current = null
    if (then) {
      setIsOpen(false)
      then()
    }
  }

  const value = useMemo<AiConnectionContextValue>(
    () => ({
      state: api.state,
      isConnected,
      isDisconnected,
      openSettings,
      requireConnection,
      markDisconnected: api.markDisconnected,
      choice,
      setChoice: setPicked,
      addModel,
      applyRunDefaults: api.applyRunDefaults,
    }),
    [
      api.state,
      api.markDisconnected,
      api.applyRunDefaults,
      isConnected,
      isDisconnected,
      openSettings,
      requireConnection,
      choice,
      addModel,
    ],
  )

  return (
    <AiConnectionContext value={value}>
      {children}
      <AiSettingsDialog
        open={isOpen}
        onOpenChange={handleOpenChange}
        api={api}
        onConnected={handleConnected}
      />
    </AiConnectionContext>
  )
}
