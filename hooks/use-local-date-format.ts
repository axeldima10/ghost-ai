"use client"

import { useFormatter, useNow } from "next-intl"

/**
 * Date formatting in the user's language (next-intl) and the browser's time
 * zone. The request config has no time zone (the server only knows its own,
 * UTC), so these are for client-rendered dates only.
 */
export function useLocalDateFormat() {
  const format = useFormatter()
  // Refreshes relative times ("2 min ago") every minute.
  const now = useNow({ updateInterval: 60_000 })
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  return {
    /** Time only for today, short date and time otherwise. */
    messageTime(date: Date): string {
      const sameDay = date.toDateString() === now.toDateString()
      return sameDay
        ? format.dateTime(date, { hour: "numeric", minute: "2-digit", timeZone })
        : format.dateTime(date, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZone,
          })
    },
    /** Full date and time, for tooltips. */
    fullDateTime(date: Date): string {
      return format.dateTime(date, { dateStyle: "full", timeStyle: "short", timeZone })
    },
    /** "2 min ago" / "il y a 2 min". */
    relative(date: Date): string {
      return format.relativeTime(date, { now, style: "short" })
    },
  }
}
