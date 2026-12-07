import type messages from "@/messages/en.json"
import type { Locale } from "@/lib/i18n/config"

// `messages/en.json` is the source of truth: translation keys and arguments
// are type-checked against it.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale
    Messages: typeof messages
  }
}
