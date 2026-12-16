import type { ReactElement } from "react"

import type { ComponentKind } from "@/types/canvas"

// Spec 48: clients and edge. Classes: `ki-o` outline, `ki-t` tone,
// `ki-h` highlight, `ki-f` solid detail (`app/globals.css`).

export const CLIENT_ICONS = {
  // Browser window: address bar with three dots, a layout block.
  "web-app": (
    <>
      <rect className="ki-t" x="5" y="8" width="38" height="32" rx="4" />
      <path className="ki-o" d="M5 16.5h38" />
      <circle className="ki-f" cx="10.5" cy="12.3" r="1.6" />
      <circle className="ki-f" cx="15.5" cy="12.3" r="1.6" />
      <circle className="ki-f" cx="20.5" cy="12.3" r="1.6" />
      <rect className="ki-h" x="10" y="22" width="12" height="12" rx="2" />
      <path className="ki-o" d="M27 23.5h10M27 29h7M27 34h9" />
    </>
  ),
  // Phone with a notch and two content rows.
  "mobile-app": (
    <>
      <rect className="ki-t" x="13" y="4" width="22" height="40" rx="5" />
      <path className="ki-o" d="M21 9h6" />
      <rect className="ki-h" x="18" y="14" width="12" height="9" rx="2" />
      <path className="ki-o" d="M18 29h12M18 34h8" />
      <circle className="ki-f" cx="24" cy="39.5" r="1.6" />
    </>
  ),
  // Monitor on a stand, a window inside.
  "desktop-app": (
    <>
      <rect className="ki-t" x="4" y="6" width="40" height="28" rx="3" />
      <rect className="ki-h" x="10" y="12" width="15" height="11" rx="1.5" />
      <path className="ki-o" d="M30 14h8M30 19h6M10 28h28M20 34l-2 7M28 34l2 7M14 41.5h20" />
    </>
  ),
  // Head and shoulders in a circle.
  user: (
    <>
      <circle className="ki-t" cx="24" cy="24" r="20" />
      <circle className="ki-h" cx="24" cy="19" r="6.5" />
      <path className="ki-o" d="M12.5 37c2-6.5 6.5-9.5 11.5-9.5S33.5 30.5 35.5 37" />
    </>
  ),
  // The user with a gear badge.
  admin: (
    <>
      <circle className="ki-t" cx="22" cy="24" r="19" />
      <circle className="ki-h" cx="22" cy="19" r="6" />
      <path className="ki-o" d="M11.5 36.5c2-6 6-9 10.5-9 3 0 5.5 1 7.5 3" />
      <circle className="ki-h" cx="36" cy="36" r="8" />
      <circle className="ki-o" cx="36" cy="36" r="2.5" />
      <path className="ki-o" d="M36 28v2.5M36 41.5V44M28 36h2.5M41.5 36H44" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>

export const EDGE_ICONS = {
  // Globe with a signpost.
  dns: (
    <>
      <circle className="ki-t" cx="20" cy="21" r="15" />
      <ellipse className="ki-o" cx="20" cy="21" rx="6.5" ry="15" />
      <path className="ki-o" d="M5 21h30" />
      <path className="ki-h" d="M30 28h11l3.5 4-3.5 4H30z" />
      <path className="ki-o" d="M34 36v8" />
    </>
  ),
  // Globe with three connected edge nodes.
  cdn: (
    <>
      <path className="ki-o" d="M17 18 10 11M31 18l7-7M24 35v4" />
      <circle className="ki-t" cx="24" cy="24" r="11" />
      <ellipse className="ki-o" cx="24" cy="24" rx="4.5" ry="11" />
      <path className="ki-o" d="M13 24h22" />
      <circle className="ki-f" cx="8" cy="9" r="4" />
      <circle className="ki-f" cx="40" cy="9" r="4" />
      <circle className="ki-f" cx="24" cy="42" r="4" />
    </>
  ),
  // One block splitting into three.
  "load-balancer": (
    <>
      <rect className="ki-t" x="15" y="4" width="18" height="11" rx="3" />
      <path className="ki-o" d="M24 15v6M24 21l-14 9M24 21v9M24 21l14 9" />
      <rect className="ki-h" x="4" y="31" width="12" height="11" rx="2.5" />
      <rect className="ki-h" x="18" y="31" width="12" height="11" rx="2.5" />
      <rect className="ki-h" x="32" y="31" width="12" height="11" rx="2.5" />
    </>
  ),
  // A gate with traffic passing through.
  "api-gateway": (
    <>
      <path className="ki-t" d="M7 43V22a17 17 0 0 1 34 0v21z" />
      <path className="ki-h" d="M15 43V24a9 9 0 0 1 18 0v19z" />
      <path className="ki-o" d="M4 33h40M38 28.5l5 4.5-5 4.5" />
    </>
  ),
  // A block with traffic going both ways.
  "reverse-proxy": (
    <>
      <rect className="ki-t" x="14" y="8" width="20" height="32" rx="4" />
      <path className="ki-o" d="M5 18h37M37.5 13.5 42 18l-4.5 4.5M43 30H6M10.5 25.5 6 30l4.5 4.5" />
    </>
  ),
  // A brick wall with a flame.
  firewall: (
    <>
      <rect className="ki-t" x="4" y="17" width="40" height="26" rx="3" />
      <path className="ki-o" d="M4 25.5h40M4 34h40M16 17v8.5M32 17v8.5M24 25.5V34M12 34v9M36 34v9" />
      <path className="ki-f" d="M24 3c4.5 3.5 6.5 7 5 11-.6 1.6-2 2.8-5 2.8s-4.4-1.2-5-2.8c-.8-2.4.3-4.3 2-6 .3 1.8 1 2.6 2 2.8C22.6 8 23 5.5 24 3z" />
    </>
  ),
  // A tunnel with a lock.
  vpn: (
    <>
      <path className="ki-t" d="M5 41V26a19 19 0 0 1 38 0v15z" />
      <path className="ki-h" d="M13 41V27a11 11 0 0 1 22 0v14z" />
      <path className="ki-o" d="M3 41h42M20.5 29.5v-2.5a3.5 3.5 0 0 1 7 0v2.5" />
      <rect className="ki-f" x="18" y="29.5" width="12" height="9" rx="2" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>
