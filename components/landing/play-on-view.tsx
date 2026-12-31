"use client"

import { useEffect, useRef, type ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * Plays its content once, when it comes near the screen (spec 52b): sets
 * `data-played`, which starts the `.reveal` and `.scene-*` animations of
 * `globals.css`. With `scene`, the element is a scene (`data-scene`) and its
 * parts play; otherwise give it `reveal` to fade the element itself in.
 * `onPlay` runs at the same moment (the hero's travelling request).
 */
export function PlayOnView({
  children,
  className,
  scene = false,
  onPlay,
}: {
  children: ReactNode
  className?: string
  scene?: boolean
  onPlay?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onPlayRef = useRef(onPlay)

  useEffect(() => {
    onPlayRef.current = onPlay
  }, [onPlay])

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const play = () => {
      element.setAttribute("data-played", "")
      onPlayRef.current?.()
    }
    if (typeof IntersectionObserver === "undefined") {
      play()
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        play()
      },
      // A little before it is fully in view, so the start is seen.
      { rootMargin: "0px 0px -12% 0px" },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} data-scene={scene ? "" : undefined} className={cn(className)}>
      {children}
    </div>
  )
}
