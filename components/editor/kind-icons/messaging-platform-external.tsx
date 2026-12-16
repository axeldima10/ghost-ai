import type { ReactElement } from "react"

import type { ComponentKind } from "@/types/canvas"

// Spec 48: messaging, platform and external services. Classes: `ki-o`
// outline, `ki-t` tone, `ki-h` highlight, `ki-f` solid detail
// (`app/globals.css`).

export const MESSAGING_ICONS = {
  // A tube holding three messages.
  "message-queue": (
    <>
      <rect className="ki-t" x="3" y="13" width="42" height="22" rx="11" />
      <rect className="ki-f" x="10" y="19" width="7.5" height="10" rx="2" />
      <rect className="ki-f" x="20.25" y="19" width="7.5" height="10" rx="2" />
      <rect className="ki-h" x="30.5" y="19" width="7.5" height="10" rx="2" />
    </>
  ),
  // A tube with flowing waves.
  "event-stream": (
    <>
      <rect className="ki-t" x="3" y="13" width="42" height="22" rx="11" />
      <path className="ki-o" d="M10 21.5c3-3 5.5-3 8 0s5 3 8 0 5.5-3 8 0 3 2 4 1M10 28.5c3-3 5.5-3 8 0s5 3 8 0 5.5-3 8 0 3 2 4 1" />
    </>
  ),
  // A broadcast tower.
  "pubsub-topic": (
    <>
      <path className="ki-t" d="M24 22 15 44h18z" />
      <circle className="ki-f" cx="24" cy="18" r="4.5" />
      <path className="ki-o" d="M15.5 10.5a11 11 0 0 0 0 15M32.5 10.5a11 11 0 0 1 0 15M9.5 5a18 18 0 0 0 0 26M38.5 5a18 18 0 0 1 0 26" />
    </>
  ),
  // A hook arrow into a plug.
  webhook: (
    <>
      <path className="ki-o" d="M7 7v16a9 9 0 0 0 9 9h11M23 27.5l4.5 4.5-4.5 4.5" />
      <rect className="ki-t" x="28" y="23" width="12" height="18" rx="3" />
      <path className="ki-o" d="M40 28h4M40 36h4" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>

export const PLATFORM_ICONS = {
  // A shield with a key.
  "auth-provider": (
    <>
      <path className="ki-t" d="M24 4 40 10v12c0 10.5-6.8 17.5-16 22C14.8 39.5 8 32.5 8 22V10z" />
      <circle className="ki-h" cx="24" cy="19" r="5" />
      <path className="ki-o" d="M24 24v11M24 30h4M24 35h3" />
    </>
  ),
  // A vault door.
  "secrets-manager": (
    <>
      <rect className="ki-t" x="5" y="5" width="38" height="35" rx="4" />
      <circle className="ki-h" cx="24" cy="22.5" r="10.5" />
      <circle className="ki-f" cx="24" cy="22.5" r="2.5" />
      <path className="ki-o" d="M24 14.5v3.5M24 27v3.5M16 22.5h3.5M28.5 22.5H32M11 40v4M37 40v4" />
    </>
  ),
  // A dashboard with a gauge and a line chart.
  monitoring: (
    <>
      <rect className="ki-t" x="4" y="6" width="40" height="31" rx="4" />
      <path className="ki-h" d="M10 29a8 8 0 0 1 16 0z" />
      <path className="ki-o" d="M18 29l3.5-6M29.5 29l4-6 3 3 4-9M18 37v4.5M30 37v4.5M13 42h22" />
    </>
  ),
  // A scroll of lines.
  logging: (
    <>
      <rect className="ki-t" x="9" y="7" width="30" height="36" rx="3" />
      <rect className="ki-h" x="6" y="4" width="36" height="7" rx="3.5" />
      <path className="ki-o" d="M15 18h18M15 24h18M15 30h12M15 36h15" />
    </>
  ),
  // A toggle switch with a flag.
  "feature-flags": (
    <>
      <rect className="ki-t" x="3" y="23" width="27" height="15" rx="7.5" />
      <circle className="ki-h" cx="22.5" cy="30.5" r="5" />
      <path className="ki-o" d="M36 7v37" />
      <path className="ki-f" d="M36 7.5h9l-2.5 4.5 2.5 4.5h-9z" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>

export const EXTERNAL_ICONS = {
  // A cloud with a plug.
  "third-party-api": (
    <>
      <path className="ki-t" d="M14 31a8 8 0 0 1-.5-16 11 11 0 0 1 21 3.5A6.3 6.3 0 0 1 35 31z" />
      <path className="ki-o" d="M20 31v5M28 31v5" />
      <rect className="ki-f" x="16.5" y="36" width="15" height="7" rx="2" />
    </>
  ),
  // A credit card.
  "payment-provider": (
    <>
      <rect className="ki-t" x="4" y="9" width="40" height="30" rx="4" />
      <rect className="ki-f" x="4" y="15.5" width="40" height="6" />
      <rect className="ki-h" x="10" y="27" width="8" height="6" rx="1.5" />
      <path className="ki-o" d="M24 30h14" />
    </>
  ),
  // An envelope with a chat bubble.
  "messaging-provider": (
    <>
      <rect className="ki-t" x="3" y="9" width="31" height="23" rx="3" />
      <path className="ki-o" d="m3.5 12 15 11 15-11" />
      <path className="ki-h" d="M30 25h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-4 4v-4h-2a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z" />
      <circle className="ki-f" cx="31.5" cy="32" r="1.3" />
      <circle className="ki-f" cx="35.5" cy="32" r="1.3" />
      <circle className="ki-f" cx="39.5" cy="32" r="1.3" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>
