import "server-only"

import { auth } from "@trigger.dev/sdk"

/** How long a run token stays valid. */
const RUN_TOKEN_EXPIRATION = "1h"

/**
 * A Trigger.dev public token that can read one run only (for
 * `useRealtimeRun`). Hand it only to the user who started the run.
 */
export function createRunReadToken(runId: string): Promise<string> {
  return auth.createPublicToken({
    scopes: { read: { runs: [runId] } },
    expirationTime: RUN_TOKEN_EXPIRATION,
  })
}
