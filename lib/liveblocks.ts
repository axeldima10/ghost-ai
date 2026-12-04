import "server-only"

import { Liveblocks } from "@liveblocks/node"

const globalForLiveblocks = globalThis as unknown as {
  liveblocks?: Liveblocks
}

function createLiveblocks(): Liveblocks {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY
  if (!secret) {
    throw new Error("Missing environment variable LIVEBLOCKS_SECRET_KEY")
  }
  return new Liveblocks({ secret })
}

/**
 * The server-side Liveblocks client. Created on first use (so builds do not
 * need the secret) and cached on `globalThis`, so hot reloads and every
 * request in a server process share one instance.
 */
export function getLiveblocks(): Liveblocks {
  globalForLiveblocks.liveblocks ??= createLiveblocks()
  return globalForLiveblocks.liveblocks
}

/**
 * Makes sure the project's room exists, creating it only if needed. Rooms are
 * private (`defaultAccesses: []`): users get in only with a token from
 * `POST /api/liveblocks-auth`, issued after the project access check.
 */
export async function ensureProjectRoom(projectId: string): Promise<void> {
  await getLiveblocks().getOrCreateRoom(projectId, { defaultAccesses: [] })
}
