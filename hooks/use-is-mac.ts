"use client"

import { useSyncExternalStore } from "react"

function subscribe() {
  return () => {}
}

/** Whether the browser runs on a Mac (or iPad / iPhone), where Cmd replaces Ctrl. */
function readIsMac(): boolean {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
      ?.platform ?? navigator.platform
  return /mac|iphone|ipad|ipod/i.test(platform)
}

/**
 * True on Apple platforms, so shortcuts show ⌘ there and Ctrl elsewhere. The
 * server render and hydration say false, then the real value follows.
 */
export function useIsMac(): boolean {
  return useSyncExternalStore(subscribe, readIsMac, () => false)
}
