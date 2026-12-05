import { Liveblocks } from "@liveblocks/node"

// The Liveblocks Node client for Trigger.dev tasks. `lib/liveblocks.ts` cannot
// be used here: it imports `server-only`, which throws outside Next.js.
// LIVEBLOCKS_SECRET_KEY must be set in the Trigger.dev environment variables.

let client: Liveblocks | undefined

export function getTaskLiveblocks(): Liveblocks {
  if (!client) {
    const secret = process.env.LIVEBLOCKS_SECRET_KEY
    if (!secret) {
      throw new Error("Missing environment variable LIVEBLOCKS_SECRET_KEY")
    }
    client = new Liveblocks({ secret })
  }
  return client
}
