"use client"

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"

/** How far below the screen the example may be when its player loads. */
const LOAD_MARGIN = "300px"

/**
 * Shows the still example, then swaps it for the player once the page has
 * settled and the example is near the screen. If the player cannot load, the
 * still stays.
 */
export function DemoLoader({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [Player, setPlayer] = useState<ComponentType | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    let cancelled = false
    async function load() {
      try {
        const { DemoPlayer } = await import("@/components/landing/demo-player")
        if (!cancelled) setPlayer(() => DemoPlayer)
      } catch {
        // Offline or blocked: the still example stays.
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        // Safari has no `requestIdleCallback`.
        if ("requestIdleCallback" in window) window.requestIdleCallback(load, { timeout: 2000 })
        else setTimeout(load, 200)
      },
      { rootMargin: LOAD_MARGIN },
    )
    observer.observe(element)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [])

  return <div ref={ref}>{Player ? <Player /> : children}</div>
}
