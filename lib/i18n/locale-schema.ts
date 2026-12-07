import { z } from "zod"

import { DEFAULT_LOCALE, LOCALES } from "@/lib/i18n/config"

/**
 * The language Ghost AI writes in, sent by the client with AI requests
 * (`POST /api/ai/design`, `POST /api/ai/spec`) and passed on to the tasks.
 * Optional: requests without it get English.
 */
export const localeSchema = z.enum(LOCALES).default(DEFAULT_LOCALE)
