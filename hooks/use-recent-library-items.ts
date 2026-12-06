"use client"

import { useMemo, useSyncExternalStore } from "react"

import { libraryItemOf, type LibraryItem } from "@/lib/component-library"
import {
  getRecentLibraryItems,
  getServerRecentLibraryItems,
  subscribeRecentLibraryItems,
} from "@/lib/library-recents"

/** The library items this user placed most recently, newest first. */
export function useRecentLibraryItems(): LibraryItem[] {
  const ids = useSyncExternalStore(
    subscribeRecentLibraryItems,
    getRecentLibraryItems,
    getServerRecentLibraryItems,
  )
  return useMemo(
    () => ids.flatMap((id) => libraryItemOf(id) ?? []),
    [ids],
  )
}
