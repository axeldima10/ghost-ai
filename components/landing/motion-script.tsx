"use client"

import { useLayoutEffect } from "react"

/** The class that lets the home page hide what waits to play (spec 52b). */
const MOTION_CLASS = "js-motion"

const SCRIPT = `document.documentElement.classList.add("${MOTION_CLASS}")`

/**
 * Marks the page as able to play its scenes before the content below it is
 * painted, so nothing shows and then vanishes. Without JavaScript the class
 * is never set and every scene shows finished. Same `text/plain` trick as
 * `ThemeScript`, so React does not warn about a script.
 */
export function MotionScript() {
  // React's dev remount resets <html> attributes: put the class back.
  useLayoutEffect(() => {
    document.documentElement.classList.add(MOTION_CLASS)
  }, [])

  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT }}
    />
  )
}
