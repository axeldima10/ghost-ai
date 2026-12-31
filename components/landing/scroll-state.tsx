"use client"

import { useEffect } from "react"

/** Scroll, in pixels, after which the header's glass grows more solid. */
const SCROLLED_AT = 24

/**
 * Sets `data-scrolled` on the element with `targetId` once the page has
 * scrolled a little (spec 52b). Renders nothing.
 */
export function ScrollState({ targetId }: { targetId: string }) {
  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target) return
    let frame = 0
    const update = () => {
      frame = 0
      target.toggleAttribute("data-scrolled", window.scrollY > SCROLLED_AT)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [targetId])

  return null
}
